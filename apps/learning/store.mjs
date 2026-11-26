/** Private, replayable learning journal. Snapshots are disposable projections. */
import { constants, lstatSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, fsyncSync, renameSync, unlinkSync, truncateSync } from 'node:fs';
import { resolve, dirname, join, parse } from 'node:path';
import { createHash, randomUUID, randomInt } from 'node:crypto';

const FILES = ['evidence.jsonl','profile.json','state.json','mastery.json','review.json','recovered-tail.txt'];
const fail = message => { throw new Error(message); };
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text = value => typeof value === 'string' && value.trim() && value.length <= 4000 ? value : fail('文字须为 1–4000 字符。');

/** Refuse symlink traversal, including existing ancestors of a new root. */
export function safeDirectory(path) {
 const absolute = resolve(path); const base = parse(absolute).root;
 let current = base;
 for (const part of absolute.slice(base.length).split(/[\\/]/u).filter(Boolean)) {
  current = join(current,part);
  try { const st = lstatSync(current); if (st.isSymbolicLink() || !st.isDirectory()) fail('学习路径须为真实目录。'); }
  catch(error) { if(error.code !== 'ENOENT') throw error; mkdirSync(current,{mode:0o700}); }
 }
 return absolute;
}

/** Local single-writer store; a lock is acquired for every transaction, including replay. */
export class LearningStore {
 constructor(root, {secrets = []} = {}) {
  this.root = safeDirectory(root); this.secrets = secrets.filter(x => typeof x === 'string' && x.length >= 8); this.events = [];
  this.transaction(() => this.project());
 }
 clean(value) { return this.redact(text(value)); }
 /** Check full input before the model; the evidence length cap is independent. */
 hasSecrets(value) { return this.redact(value)!==value; }
 redact(value) {
  let result = value;
  for(const secret of this.secrets) result = result.split(secret).join('[密钥已移除]');
  return result.replace(/sk-[a-zA-Z0-9_-]{16,}/gu,'[密钥已移除]')
   .replace(/(Bearer\s+)[a-zA-Z0-9._-]{12,}/giu,'$1[已移除]')
   .replace(/((?:api[_ -]?key|token|password|密钥|密码)\s*[:=]\s*)\S+/giu,'$1[已移除]');
 }
 checkFiles() {
  safeDirectory(this.root);
  for(const name of [...FILES,'.lock']) {
   try { const st = lstatSync(join(this.root,name)); if(!st.isFile() || st.isSymbolicLink() || st.nlink !== 1) fail('学习文件不是独占的普通文件。'); }
   catch(error) { if(error.code !== 'ENOENT') throw error; }
  }
 }
 transaction(operation) {
  this.checkFiles(); const path = join(this.root,'.lock'); let fd;
  try { fd = openSync(path, 'wx', 0o600); }
  catch(error) {
   if(error.code !== 'EEXIST') throw error;
   const owner = Number(readFileSync(path,'utf8'));
   if(!Number.isSafeInteger(owner) || owner <= 0) fail('学习记录锁无效，请检查 .lock。');
   try { process.kill(owner,0); fail('学习记录正被另一操作使用。'); }
   catch(probe) { if(probe.code !== 'ESRCH') throw probe; }
   unlinkSync(path); fd = openSync(path,'wx',0o600);
  }
  try { writeFileSync(fd,String(process.pid)); fsyncSync(fd); this.replay(); return operation(); }
  finally { closeSync(fd); unlinkSync(path); }
 }
 atomic(name,value) {
  const target = join(this.root,name), temp = join(this.root,`.${name}.${randomUUID()}.tmp`);
  const fd = openSync(temp, 'wx', 0o600);
  try { writeFileSync(fd, value); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(temp,target);
  // Directory fsync is supported on the target POSIX platform; Windows may reject it.
  if(process.platform !== 'win32') { const dir = openSync(this.root,'r'); try { fsyncSync(dir); } finally { closeSync(dir); } }
 }
 replay() {
  const path = join(this.root,'evidence.jsonl'); let bytes;
  try { bytes = readFileSync(path); } catch(error) {
   if(error.code !== 'ENOENT') throw error;
   const fd=openSync(path,'wx',0o600); try { fsyncSync(fd); } finally { closeSync(fd); }
   bytes = Buffer.alloc(0);
  }
  if(bytes.length && bytes.at(-1) !== 10) {
   const end = bytes.lastIndexOf(10)+1; this.atomic('recovered-tail.txt',bytes.subarray(end)); truncateSync(path,end); bytes = bytes.subarray(0,end);
  }
  const events = []; let previous = null;
  for(const line of bytes.toString('utf8').split('\n').filter(Boolean)) {
   const row = JSON.parse(line); const {digest,...body} = row;
   if(row.version !== 1 || row.seq !== events.length+1 || row.prev !== previous || digest !== hash(body)) fail('学习证据校验失败，已停止读取。请从可信备份恢复。');
   events.push(row); previous = digest;
  }
  this.events = events;
 }
 append(type,data) {
  const body = {version:1,seq:this.events.length+1,id:randomUUID(),time:new Date().toISOString(),prev:this.events.at(-1)?.digest ?? null,type,data};
  const row = {...body,digest:hash(body)}; const fd = openSync(join(this.root,'evidence.jsonl'),constants.O_WRONLY|constants.O_APPEND|constants.O_CREAT|constants.O_NOFOLLOW,0o600);
  try { writeFileSync(fd,JSON.stringify(row)+'\n'); fsyncSync(fd); } finally { closeSync(fd); }
  this.events.push(row); this.project(); return row.id;
 }
 snapshot() {
  const removed = new Set(this.events.filter(e=>e.type==='remove').map(e=>e.data.id));
  const records = []; const evidence = []; let paused = false, assessment = null, goal = null;
  const grades = [];
  for(const e of this.events) {
   const d = e.data;
   if(e.type==='goal' && !removed.has(e.id)) goal={text:d.text,evidence:e.id,kind:'self_report'};
   if(e.type==='pause') { paused = true; assessment = null; }
   if(e.type==='resume') paused = false;
   if(e.type==='test/start') assessment = {id:e.id,session:d.session,question:d.question,started:e.time};
   if(e.type==='test/cancel' || e.type==='test/grade') assessment = null;
   if(e.type==='test/grade' && !removed.has(e.id) && !removed.has(d.test)) grades.push(e);
   if(removed.has(e.id)) continue;
   if(e.type==='input') evidence.push({id:e.id,kind:'self_report',text:d.text,session:d.session,message:d.message});
   if(e.type==='record' && d.refs.every(id=>!removed.has(id))) records.push({id:e.id,...d});
   if(e.type==='correct') {
    const record = records.find(r=>r.id===d.id); if(record) { record.text=d.text; record.kind='self_report'; record.correction=e.id; }
   }
  }
  const last = grades.at(-1);
  return {
   version:1,revision:this.events.length,
   profile:{goal,subject:null,source:goal?'student':'unknown'},
   state:{paused,assessment,next:records.filter(r=>r.kind==='plan').at(-1) ?? null}, records,evidence:evidence.slice(-20),
   mastery:{topic:'导数求值',status:last ? last.data.correct?'provisional':'needs-practice':'unknown',attempts:grades.length,correct:grades.filter(e=>e.data.correct).length,evidence:grades.map(e=>e.id),scope:'仅应用内独立作答；外部辅助未知'},
   review:grades.flatMap(e=>[2,7].map(days=>({topic:'导数求值',due:new Date(Date.parse(e.time)+days*86400000).toISOString(),kind:days===2?'delayed':'transfer',evidence:e.id,status:'planned'})))
  };
 }
 project() { const s = this.snapshot(); for(const name of ['profile','state','mastery','review']) this.atomic(`${name}.json`,JSON.stringify({revision:s.revision,value:s[name]},null,2)+'\n'); }
 /** Refresh from the journal before returning model-visible state. Answers are never exposed. */
 read() { return this.transaction(()=>this.snapshot()); }
 observe(input,session,message) {
  return this.transaction(()=>{
   const existing = this.events.find(e=>e.type==='input' && e.data.session===session && e.data.message===message);
   return existing?.id ?? this.append('input',{text:this.clean(input),session:text(session),message:text(message),assistance:'unknown'});
  });
 }
 record(input) {
  return this.transaction(()=>{
   if(!input || !['self_report','hypothesis','plan','assisted_observation'].includes(input.kind)) fail('请选择自述、假设、计划或辅助观察。');
   const cleaned = this.clean(input.text); const refs = input.refs;
   const removed = new Set(this.events.filter(e=>e.type==='remove').map(e=>e.data.id));
   if(!Array.isArray(refs) || refs.length < 1 || refs.length > 8 || refs.some(id=>removed.has(id) || !this.events.some(e=>e.id===id && e.type==='input'))) fail('记录需要有效的学生输入证据。');
   if(input.kind==='self_report' && !refs.some(id=>this.events.find(e=>e.id===id).data.text.includes(cleaned))) fail('自述须逐字引用学生原话。');
   return this.append('record',{kind:input.kind,text:cleaned,refs:[...new Set(refs)],assistance:'assisted'});
  });
 }
 correct(id,content) { return this.transaction(()=>{ if(!this.snapshot().records.some(r=>r.id===id)) fail('未找到可修正记录。'); return this.append('correct',{id,text:this.clean(content)}); }); }
 remove(id) { return this.transaction(()=>{ if(!this.events.some(e=>e.id===id)) fail('未找到记录。'); return this.append('remove',{id}); }); }
 pause() { return this.transaction(()=>this.append('pause',{})); }
 resume() { return this.transaction(()=>this.append('resume',{})); }
 setGoal(content) { return this.transaction(()=>this.append('goal',{text:this.clean(content)})); }
 startTest(session, kind = 'baseline') {
  return this.transaction(()=>{
   const s = this.snapshot(); if(s.state.paused || s.state.assessment) fail('请先恢复学习或结束当前测验。');
   if(!['baseline','delayed','transfer'].includes(kind)) fail('测验类型为 baseline、delayed 或 transfer。');
   const prior=this.events.findLast(e=>e.type==='test/grade' && e.data.kind==='baseline' && this.snapshot().mastery.evidence.includes(e.id));
   const days=kind==='delayed'?2:7;
   if(kind!=='baseline' && (!prior || Date.now()-Date.parse(prior.time)<days*86400000)) fail(`此验证需要距基线测验至少 ${days} 天；现在可做 baseline 练习。`);
   const a=randomInt(1,10), b=randomInt(-9,10), x=randomInt(-4,5);
   const stem=kind==='transfer'?`曲线 y=${a}x²+(${b})x 在横坐标 ${x} 处的切线斜率是多少？`:`f(x)=${a}x²+(${b})x，求 f′(${x})。`;
   const question=`独立短测（${kind}）：${stem}请输入 /learn submit 数值；提交前模型暂停。需要讲解可 /learn cancel。`;
   const id = this.append('test/start',{session:text(session),kind,baseline:prior?.id ?? null,question,answer:2*a*x+b,topic:'导数求值',assistance:'independent-in-app'});
   return {id,question};
  });
 }
 submitTest(session,answer) {
  return this.transaction(()=>{
   const current=this.snapshot().state.assessment; if(!current || current.session!==session) fail('此会话没有进行中的测验。');
   if(typeof answer!=='string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(answer.trim()) || !Number.isFinite(Number(answer))) fail('请输入一个有限数值，或取消测验后讲解。');
   const test=this.events.find(e=>e.id===current.id); const correct=Number(answer)===test.data.answer;
   const data={test:test.id,kind:test.data.kind,baseline:test.data.baseline,answer:Number(answer),correct,assistance:'independent-in-app',topic:'导数求值',externalAssistance:'unknown'};
   const id=this.append('test/grade',data); return {id,...data,expected:test.data.answer};
  });
 }
 cancelTest(session) { return this.transaction(()=>{ const current=this.snapshot().state.assessment; if(!current || current.session!==session) fail('此会话没有进行中的测验。'); return this.append('test/cancel',{test:current.id,assistance:'unknown'}); }); }
}
