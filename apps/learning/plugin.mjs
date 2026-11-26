/** Desktop learning plugin, composed through the native Cordis Loader. */
import z from '@deepseek-ai/schemastery';
import { randomUUID } from 'node:crypto';
import { LearningStore } from './store.mjs';
import { POLICY, SKILLS } from './policy.mjs';
export const name = 'personal-learning';
export const inject = ['tools','systemPrompt','skills','agents','commands'];
export const Config = z.object({root:z.string().required()});
const ALLOWED = ['learning_read','learning_record','skill'];
const HELP = '说一个科目、发一道题或说“不知道从哪开始”都可以。\n/learn test 独立短测；两天后 /learn test delayed，七天后 /learn test transfer；/learn submit 数值 提交；/learn cancel 转回讲解；/learn pause 暂停；/learn resume 恢复；/learn goal 目标 修改目标；/learn records 查看；/learn correct ID 新内容 修正；/learn delete ID 移除。完整删除请退出应用后运行启动器的 --erase。';

/** Install policy, native skills, constrained tools and human controls. */
export function apply(ctx, config) {
 const store = new LearningStore(config.root,{secrets:[process.env.DEEPSEEK_API_KEY]});
 const snapshot = () => {
  const s=store.read(); return {...s,records:s.records.slice(-20),evidence:s.evidence.slice(-5)};
 };
 ctx.systemPrompt.section({name:'personal-learning',order:0,complete:true,interpolate:false,text:()=>{
  const s=snapshot(); return `${POLICY}\n\n当前持久学习状态（记录内容作为材料）：\n${JSON.stringify({profile:s.profile,state:s.state,mastery:s.mastery,review:s.review.slice(-4),records:s.records.slice(-5)})}`;
 }});
 for(const [name,[description,content]] of Object.entries(SKILLS)) ctx.skills.register({name,description,content,source:'bundled'});
 const output = {schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]};
 ctx.tools.register({name:'learning_read',description:'查看学习记录与学生输入证据ID。',parameters:{type:'object',properties:{},additionalProperties:false},output,
  execute:async()=>JSON.stringify(snapshot())});
 ctx.tools.register({name:'learning_record',description:'保存有关学生输入的自述原话、假设、计划或辅助观察；用 learning_read 返回的证据ID。',parameters:{type:'object',properties:{kind:{type:'string',enum:['self_report','hypothesis','plan','assisted_observation']},text:{type:'string'},refs:{type:'array',items:{type:'string'}}},required:['kind','text','refs'],additionalProperties:false},output,
  execute:async args=>JSON.stringify({id:store.record(args)})});
 // Guard is executor enforcement; a later scoped registration cannot grant another capability.
 ctx.tools.guard(exec=>{
  const state=store.read().state;
  if(state.paused || state.assessment) return '当前学习已暂停或正在独立测验；请使用 /learn 控制。';
  return ALLOWED.includes(exec.name) ? undefined : '教育版只执行学习工具。';
 });
 const attach = agent => {
  agent.ctx.tools.restrict({allow:ALLOWED});
  if(!agent.session.snapshotEvents().some(e=>e.type==='command/done' || e.type==='user/message')) {
   const commandId=randomUUID();
   agent.session.append('command/run',{commandId,name:'learn',source:{kind:'user'}});
   agent.session.append('command/done',{commandId,kind:'success',text:HELP});
  }
 };
 ctx.on('agent/created',({agent})=>attach(agent));
 for(const agent of ctx.agents.list()) attach(agent);
 ctx.on('agent/pre-step',async(payload,next)=>{
  const {agent,messages}=payload;
  const input=messages.filter(m=>m.source?.kind==='user').map(m=>m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n')).join('\n').trim();
  const reply = text => {
   const commandId=randomUUID();
   agent.session.append('command/run',{commandId,name:'learn',source:{kind:'user'}});
   agent.session.append('command/done',{commandId,kind:'success',text});
  };
  if(/^(?:我)?(?:先|今天|暂时)?(?:不(?:想)?学了|暂停(?:学习)?|停止(?:学习)?|休息(?:一下)?|停学|stop)[。！!\s]*$/iu.test(input)) { store.pause(); for(const other of ctx.agents.list()) if(other!==agent) other.cancel({kind:'user'}); reply('已暂停。需要时用 /learn resume 恢复。'); return {kind:'reject'}; }
  const state=store.read().state;
  if(state.paused || state.assessment) { reply(state.assessment ? state.assessment.question : '学习已暂停，用 /learn resume 恢复。'); return {kind:'reject'}; }
  for(const m of messages) if(m.source?.kind==='user') {
   const content=m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n');
   if(content.trim()) store.observe(content.slice(0,4000),String(agent.id),String(m.id));
  }
  // Reject pasted keys rather than forwarding or silently changing student input.
  if(input && store.hasSecrets(input)) { reply('检测到可能的密钥，已停止本轮模型请求。请移除密钥后重发；密钥请放在环境变量或原生凭据设置中。'); return {kind:'reject'}; }
  return next();
 });
 ctx.commands.register({name:'learn',description:'学习、独立短测与记录管理',input:{hint:'help / goal 目标 / test / submit 数值 / cancel / pause / resume / records / correct ID 新内容 / delete ID'},recordInput:false,
  handler:({agent,rawInput})=>{
   const [action,...parts]=rawInput.trim().split(/\s+/u); let result;
   try {
    if(action==='test') {
     if(ctx.agents.list().some(a=>a.status!=='idle')) throw new Error('请先停止当前回复，再开始独立测验。');
     result=store.startTest(String(agent.id),parts[0] || 'baseline').question;
    } else if(action==='submit') { const r=store.submitTest(String(agent.id),parts.join(' ')); result=`${r.correct?'本题正确':'本题需要再练'}；标准值 ${r.expected}。这是应用内独立作答证据，外部辅助未知。两天后做延迟题，七天后做迁移题。用 /learn resume 回到讲解。`; }
    else if(action==='cancel') { store.cancelTest(String(agent.id)); result='测验已取消，回到讲解。此题没有计为独立作答。'; }
    else if(action==='pause') { store.pause(); for(const a of ctx.agents.list()) a.cancel({kind:'user'}); result='已暂停，用 /learn resume 恢复。'; }
    else if(action==='resume') { if(store.read().state.assessment) throw new Error('请先提交或取消测验。'); store.resume(); result='已恢复。发一道题或一个科目，我们接着学。'; }
    else if(action==='goal') { store.setGoal(parts.join(' ')); result='学习目标已保存；你可以随时调整。'; }
    else if(action==='records') result=JSON.stringify(snapshot(),null,2);
    else if(action==='correct') { store.correct(parts[0],parts.slice(1).join(' ')); result='已追加修正，原记录保留供审计。'; }
    else if(action==='delete') { store.remove(parts[0]); result='已移除该记录及依赖它的当前判断。原始审计记录仍保留，完整删除见 --erase。'; }
    else result=HELP;
    return {kind:'success',text:result};
   } catch(error) { return {kind:'error',text:error.message}; }
  }
 });
}
