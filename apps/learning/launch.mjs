/** Prepare a private Desktop profile, then use the upstream Desktop launcher. */
import { existsSync, readFileSync, writeFileSync, readdirSync, rmSync, lstatSync, openSync, closeSync, unlinkSync, renameSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { safeDirectory, LearningStore } from './store.mjs';
const APP = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(APP,'../..');
const MARKER = 'dsh-personal-learning-desktop-v1\n';
const DISABLE = ['agent-instructions','skill-filesystem','upstream-skills','session-telemetry-otel','tool-plugin-manager','tool-executor-ptc','session-title-llm','creation-recommendations','client-ui-creation-recommendations','plugin-recommendations','client-ui-plugin-recommendations'];

/** Refuse mutation while the owned launcher still runs. */
function assertStopped(root) {
 const lock=join(root,'.launch-lock');
 if(!existsSync(lock)) return;
 const st=lstatSync(lock);
 if(st.isSymbolicLink() || !st.isFile() || st.nlink!==1) throw new Error('启动锁须为独占普通文件。');
 const owner=Number(readFileSync(lock,'utf8'));
 if(!Number.isSafeInteger(owner) || owner<=0) throw new Error('启动锁无效。');
 try { process.kill(owner,0); throw new Error('教育版已在运行，请先退出应用。'); }
 catch(error) { if(error.code!=='ESRCH') throw error; }
}

/** Idempotently prepare only an empty or education-owned directory. */
export function prepareDesktop(root = join(REPO,'.learning-desktop'), {pluginPath = join(APP,'plugin.mjs')} = {}) {
 root = safeDirectory(root); const marker=join(root,'.learning-owner');
 if(existsSync(marker)) {
  if(lstatSync(marker).isSymbolicLink() || readFileSync(marker,'utf8')!==MARKER) throw new Error('学习目录所有权标记无效。');
 } else {
  if(readdirSync(root).length) throw new Error('请选择空目录，避免修改已有个人配置。');
  writeFileSync(marker,MARKER,{flag:'wx',mode:0o600});
 }
 assertStopped(root);
 const home=safeDirectory(join(root,'home')), data=safeDirectory(join(root,'learning'));
 const profile=safeDirectory(join(home,'profiles','desktop'));
 const userData=safeDirectory(join(root,'electron-user-data'));
 const store=new LearningStore(data);
 const write=(name,content)=>{
  const path=join(profile,name);
  if(existsSync(path) && (lstatSync(path).isSymbolicLink() || !lstatSync(path).isFile())) throw new Error('桌面配置须为普通文件。');
  const tmp=join(profile,`${name}.${process.pid}.${Date.now()}.tmp`); const fd=openSync(tmp,'wx',0o600);
  try { writeFileSync(fd,content); } finally { closeSync(fd); }
  // Rename is atomic; the store owns crash recovery for learning data.
  renameSync(tmp,path); return Promise.resolve();
 };
 // Configuration is JSON (a YAML subset), with no executable YAML expressions.
 const rows=[...DISABLE.map(id=>({id,disabled:true})),
  {id:'tool-executor-native',disabled:false},
  {id:'product-analytics',config:{enabled:false}},
  {id:'tool-skill',config:{excludedSkills:[]}},
  {id:'workspace-controller',config:{documentsDirectory:root}},
  {id:'agent-loop',config:{agents:[{id:'personal-learning',sessionId:'personal-learning-home',cwd:safeDirectory(join(root,'deepseek-harness','default-workspace'))}]}},
  {id:'agent-default-model',config:{provider:'deepseek-official',model:'deepseek-flash'}},
  {insert:[{id:'personal-learning',name:pluginPath,config:{root:data}}]}];
 const ready=Promise.all([
  write('cordis.patch.yml',JSON.stringify(rows,null,2)+'\n'),
  ...(!existsSync(join(profile,'package.json')) ? [write('package.json',JSON.stringify({name:'dsh-learning-desktop-profile',private:true,dependencies:{},dsh:{profile:{bundles:['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app']}}},null,2)+'\n')] : [])
 ]);
 return {root,home,data,profile,userData,store,ready,environment:{...process.env,DSH_HOME:home,DSH_AGENTS_HOME:join(root,'agents'),DSH_DESKTOP_USER_DATA_DIR:userData,DSH_TELEMETRY_DISABLED:'1',DSH_DESKTOP_OPEN_DEVTOOLS:'0'}};
}

async function main() {
 const args=process.argv.slice(2); const root=process.env.DSH_LEARNING_HOME ?? join(REPO,'.learning-desktop');
 const prepared=prepareDesktop(root); await prepared.ready;
 if(args.includes('--erase')) {
  if(!args.includes('--confirm-erase')) throw new Error('完整删除学习资料、桌面聊天和本地凭据：退出教育版后使用 --erase --confirm-erase。');
  const lock=join(prepared.root,'.launch-lock');
  if(existsSync(lock)) {
   const owner=Number(readFileSync(lock,'utf8'));
   if(!Number.isSafeInteger(owner) || owner<=0) throw new Error('启动锁无效。');
   try { process.kill(owner,0); throw new Error('请先退出教育版桌面应用。'); } catch(error) { if(error.code!=='ESRCH') throw error; }
  }
  rmSync(prepared.root,{recursive:true}); console.log('教育版本地目录已删除。外部 API 服务端记录不在本地删除范围内。'); return;
 }
 if(args.includes('--prepare')) { console.log(`已准备教育版 Desktop：${prepared.root}`); return; }
 const [major,minor,patch]=process.versions.node.split('.').map(Number);
 if(!(major===24 && (minor>22 || minor===22 && patch>=3) || major===26 && (minor>13 || minor===13 && patch>=1) || major>26)) throw new Error('此上游需要 Node ^24.22.3 或 >=26.13.1。准备完成；请使用符合版本的本地 Node 启动。');
 const lock=join(prepared.root,'.launch-lock');
 if(existsSync(lock)) {
  const owner=Number(readFileSync(lock,'utf8'));
  try { process.kill(owner,0); throw new Error('教育版已在运行。'); } catch(error) { if(error.code!=='ESRCH') throw error; }
  unlinkSync(lock);
 }
 const fd=openSync(lock,'wx',0o600); writeFileSync(fd,String(process.pid)); closeSync(fd);
 try {
  const command=process.platform==='win32'?'pnpm.cmd':'pnpm';
  const child=spawn(command,['run',args.includes('--skip-build')?'start:desktop':'dev:desktop'],{cwd:REPO,env:prepared.environment,stdio:'inherit'});
  const cancel=()=>child.kill('SIGTERM'); process.once('SIGINT',cancel); process.once('SIGTERM',cancel);
  try { await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error(`Desktop 启动退出：${code}`)));}); }
  finally {process.off('SIGINT',cancel);process.off('SIGTERM',cancel);}
 } finally { unlinkSync(lock); }
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(error=>{console.error(error.message);process.exitCode=1;});
