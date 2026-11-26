import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {prepareDesktop} from '../launch.mjs';
test('packaged plugin path is used without source checkout assumptions',async t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'learning-packaged-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const pluginPath=resolve(root,'resources','learning','plugin.mjs');const p=prepareDesktop(join(root,'student'),{pluginPath});await p.ready;
 const rows=JSON.parse(readFileSync(join(p.profile,'cordis.patch.yml'),'utf8'));
 assert.equal(rows.find(r=>r.insert).insert[0].name,pluginPath);
});
