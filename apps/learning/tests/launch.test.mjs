import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareDesktop } from '../launch.mjs';
const setup=t=>{const p=mkdtempSync(join(realpathSync(tmpdir()),'learning-desktop-'));t.after(()=>rmSync(p,{recursive:true,force:true}));return p;};
test('Desktop preparation needs no key; repeat starts preserve evidence and own config',async t=>{
 const root=join(setup(t),'app'); const a=prepareDesktop(root); await a.ready; a.store.observe('不知道从哪开始','s','m');
 const b=prepareDesktop(root); await b.ready; assert.equal(b.store.events.length,1);
 const patch=JSON.parse(readFileSync(join(b.profile,'cordis.patch.yml')));
 assert.equal(patch.find(r=>r.id==='agent-default-model').config.model,'deepseek-flash');
 assert.equal(patch.find(r=>r.id==='agent-instructions').disabled,true);
 assert.equal(patch.find(r=>r.id==='skill-filesystem').disabled,true);
 assert.equal(b.environment.DSH_HOME,join(root,'home')); assert.equal(b.environment.DSH_TELEMETRY_DISABLED,'1');
 assert.ok(!JSON.stringify(patch).includes('apiKey')); assert.ok(patch.find(r=>r.insert).insert[0].name.endsWith('plugin.mjs'));
});
test('an existing unowned directory and symlink config are refused',async t=>{
 const dir=setup(t); writeFileSync(join(dir,'other'),'untouched'); assert.throws(()=>prepareDesktop(dir));
 const root=join(dir,'owned'),p=prepareDesktop(root); await p.ready;
 rmSync(join(p.profile,'cordis.patch.yml')); symlinkSync(join(dir,'other'),join(p.profile,'cordis.patch.yml'));
 assert.throws(()=>prepareDesktop(root)); assert.equal(readFileSync(join(dir,'other'),'utf8'),'untouched');
});
test('a running launcher prevents config changes and erase preparation',async t=>{
 const root=join(setup(t),'owned'),a=prepareDesktop(root);await a.ready;
 const before=readFileSync(join(a.profile,'cordis.patch.yml'),'utf8');writeFileSync(join(root,'.launch-lock'),String(process.pid));
 assert.throws(()=>prepareDesktop(root));assert.equal(readFileSync(join(a.profile,'cordis.patch.yml'),'utf8'),before);
});
