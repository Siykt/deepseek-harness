import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realpathSync, mkdtempSync, readFileSync, writeFileSync, symlinkSync, rmSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LearningStore } from '../store.mjs';
const setup = t => { const dir = mkdtempSync(join(realpathSync(tmpdir()), 'learning-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return { dir, root: join(dir, 'student') }; };
test('first and repeat startup retain unknowns and records', t => {
 const {root} = setup(t); const a = new LearningStore(root); assert.equal(readFileSync(join(root,'evidence.jsonl'),'utf8'),''); const id = a.observe('我数学不太会', 's1', 'm1');
 const b = new LearningStore(root); assert.equal(b.observe('我数学不太会','s1','m1'), id);
 assert.equal(b.snapshot().profile.goal, null); assert.equal(b.snapshot().mastery.status,'unknown');
 assert.equal(b.events.length, 1); for (const f of ['profile','state','mastery','review']) assert.ok(JSON.parse(readFileSync(join(root,`${f}.json`))));
});
test('linked self reports require a verbatim quote; model claims remain hypotheses', t => {
 const a = new LearningStore(setup(t).root); const id = a.observe('我想提高数学成绩', 's1','m1');
 assert.throws(() => a.record({kind:'self_report',text:'我考了满分',refs:[id]}));
 assert.throws(() => a.record({kind:'hypothesis',text:'可能缺前置知识',refs:['missing']}));
 const r = a.record({kind:'self_report',text:'提高数学成绩',refs:[id]});
 assert.equal(a.snapshot().records[0].id,r); assert.equal(a.snapshot().mastery.status,'unknown');
 assert.throws(() => a.record({kind:'fact',text:'已经掌握',refs:[id]}));
});
test('corrections and deletion append evidence, invalidate references, survive resume', t => {
 const {root} = setup(t); const a = new LearningStore(root); const id = a.observe('我想提高数学', 's','m');
 const record = a.record({kind:'hypothesis',text:'需要诊断',refs:[id]}); a.correct(record,'需要验证运算');
 assert.equal(a.snapshot().records[0].text,'需要验证运算'); a.remove(id);
 assert.equal(new LearningStore(root).snapshot().records.length,0); assert.equal(a.events.length,4);
});
test('interrupted journal tail recovers; committed corruption fails closed', t => {
 const {root} = setup(t); const a = new LearningStore(root); a.observe('数学','s','m');
 appendFileSync(join(root,'evidence.jsonl'), '{"partial":'); const b = new LearningStore(root);
 assert.equal(b.events.length,1); assert.ok(readFileSync(join(root,'recovered-tail.txt'),'utf8'));
 writeFileSync(join(root,'evidence.jsonl'),readFileSync(join(root,'evidence.jsonl'),'utf8').replace('数学','英语'));
 assert.throws(() => new LearningStore(root));
});
test('journal wins over damaged snapshots', t => {
 const {root} = setup(t); new LearningStore(root).observe('数学','s','m'); writeFileSync(join(root,'state.json'),'{');
 assert.equal(new LearningStore(root).events.length,1);
});
test('symlinks in root ancestors and files are refused', t => {
 const {dir,root} = setup(t); const a = new LearningStore(root); symlinkSync(root,join(dir,'link'));
 assert.throws(() => new LearningStore(join(dir,'link','child')));
 rmSync(join(root,'state.json')); symlinkSync(join(dir,'outside'),join(root,'state.json')); assert.throws(() => a.observe('a','s','m'));
 assert.equal(a.events.length,0);
});
test('secrets are redacted before persistence', t => {
 const a = new LearningStore(setup(t).root, {secrets:['example-secret-value']});
 assert.equal(a.hasSecrets('文字'.repeat(4000)+'example-secret-value'),true);
 a.observe('key=example-secret-value sk-abcdefghijklmnopqrstuvwx', 's','m');
 assert.ok(!JSON.stringify(a.events).includes('example-secret-value')); assert.ok(!JSON.stringify(a.events).includes('sk-abcdefghijkl'));
});
test('pause and assessment persist; ownership, assistance and repeat grading are bounded', t => {
 const {root} = setup(t); const a = new LearningStore(root); a.pause(); assert.equal(new LearningStore(root).snapshot().state.paused,true);
 assert.throws(() => a.startTest('s')); a.resume(); const q = a.startTest('s');
 assert.ok(!JSON.stringify(q).includes('answer')); assert.throws(() => a.submitTest('other','3'));
 assert.throws(() => a.submitTest('s','不知道')); assert.ok(a.snapshot().state.assessment);
 const result = a.submitTest('s','-999'); assert.equal(result.correct,false); assert.equal(result.assistance,'independent-in-app');
 assert.throws(() => a.submitTest('s','3')); assert.equal(new LearningStore(root).snapshot().mastery.attempts,1);
 assert.ok(a.snapshot().review.length); assert.equal(a.snapshot().mastery.status,'needs-practice');
});
test('delayed and near-transfer assessments require elapsed time and link baseline evidence', t=>{
 const a=new LearningStore(setup(t).root);a.startTest('s');const baseline=a.submitTest('s','-999');
 assert.throws(()=>a.startTest('s','delayed'));assert.throws(()=>a.startTest('s','transfer'));
 t.mock.timers.enable({apis:['Date'],now:Date.now()+8*86400000});
 const q=a.startTest('s','transfer');assert.ok(q.question.includes('切线斜率'));const grade=a.submitTest('s','-999');
 assert.equal(grade.baseline,baseline.id);assert.equal(grade.kind,'transfer');
});
test('correct deterministic grade is provisional and assisted observations cannot promote mastery',t=>{
 const a=new LearningStore(setup(t).root);const input=a.observe('我懂了','s','m');
 a.record({kind:'assisted_observation',text:'在讲解下完成了例题',refs:[input]});assert.equal(a.snapshot().mastery.status,'unknown');
 const q=a.startTest('s');const m=/f\(x\)=(\d+)x²\+\((-?\d+)\)x，求 f′\((-?\d+)\)/u.exec(q.question);assert.ok(m);
 assert.equal(a.submitTest('s',String(2*Number(m[1])*Number(m[3])+Number(m[2]))).correct,true);
 assert.equal(a.snapshot().mastery.status,'provisional');
});
