import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {initialState,execute,dashboard,charts,requirementMatrix,matrixStatus,collect,summaryCSV,restoreState,reportBundle,validateState} from '../src/business.js';
import {Store} from '../server/store.mjs';
import {api} from '../server/api.mjs';
const seed=JSON.parse(readFileSync(new URL('../src/seed.json',import.meta.url)));
const context={today:'2026-11-28',id:(()=>{let i=0;return()=>'test-'+(++i);})()};
test('VBA source data separates four worksheet units and excludes templates',()=>{const s=initialState(seed);validateState(s,seed);assert.deepEqual(s.assets.map(a=>a.controls.length),[37,8,14,34]);assert.equal(collect(s).length,93);assert.equal(s.template.length,93);assert.equal(dashboard(s,context.today).totals.open,89);});
test('all matrix status branches, absent controls, and exclusions',()=>{assert.deepEqual(['Not In Place','Not In Place*','In Place - Evidence Pending','In Place - Validated','In Place - Validated*','Not Applicable',''].map(matrixStatus),['No','No','Pending','Yes','Yes','N/A','—']);let s=initialState(seed);const m=requirementMatrix(s,seed);assert.equal(m.rows.length,93);assert.equal(m.columns.length,4);assert.deepEqual(m.rows.find(r=>r.id==='A.7.1').values,['—','—','Pending','—']);s=execute(s,{type:'updateAsset',payload:{assetId:s.assets[2].id,included:false}},seed,context).state;assert.equal(requirementMatrix(s,seed).columns.length,3);assert.equal(collect(s).length,79);assert.equal(dashboard(s).totals.pending,0);});
test('template clean, edit, populate and multi-unit copy match VBA semantics',()=>{let s=initialState(seed);s=execute(s,{type:'cleanTemplate'},seed).state;assert.equal(s.template.length,1);s=execute(s,{type:'updateTemplate',payload:{changes:{owner:'Risk team',impact:2,due:'2026-12-20'}}},seed).state;s=execute(s,{type:'populateTemplate'},seed).state;assert.equal(s.template.length,93);assert.ok(s.template.every(c=>c.owner==='Risk team'&&c.impact===2&&c.due==='2026-12-20'));const r=execute(s,{type:'createAssets',payload:{names:[' New Unit ','new unit','Second Unit']}},seed,context);assert.equal(r.state.assets.length,6);assert.ok(r.message.includes('Existing names skipped'));assert.equal(r.state.assets[4].controls.length,93);r.state.assets[4].controls[0].owner='Changed';assert.equal(r.state.template[0].owner,'Risk team');assert.equal(r.state.assets[5].controls[0].owner,'Risk team');});
test('archive and restore retain records but remove reports',()=>{let s=initialState(seed);const id=s.assets[0].id;s=execute(s,{type:'archiveAssets',payload:{ids:[id]}},seed).state;assert.equal(collect(s).length,56);assert.equal(s.assets[0].controls.length,37);assert.throws(()=>execute(s,{type:'updateControl',payload:{assetId:id,controlId:'A.5.1',changes:{owner:'X'}}},seed));s=execute(s,{type:'restoreAsset',payload:{assetId:id}},seed).state;assert.equal(collect(s).length,93);});
test('dashboard due/update boundaries and chart partitions are exclusive',()=>{const s=initialState(seed);s.assets=s.assets.slice(0,1);const a=s.assets[0];a.controls=a.controls.slice(0,6);['2026-11-28','2026-11-14','2026-11-13','','2026-12-01','2026-11-20'].forEach((due,i)=>{a.controls[i].due=due;a.controls[i].updated=['2026-11-28','2026-11-14','2026-10-29','2026-10-28','','2026-11-24'][i];});a.controls[5].status='Not Applicable';const d=dashboard(s,context.today).totals;assert.equal(d.applicable,5);assert.equal(d.onTrack,2);assert.equal(d.overdueRecent,1);assert.equal(d.overdueSevere,1);assert.equal(d.undated,1);assert.equal(d.updatedRecent,1);assert.equal(d.updatedAging,2);assert.equal(d.updatedOld,1);assert.equal(d.updatedThisWeek,1);const c=charts(s,context.today)[0];assert.equal(c.segments.reduce((n,s)=>n+s.value,0),5);assert.equal(c.segments.find(s=>s.label==='On track').value,2);});
test('summary preserves real tracking/date/risk fields and evidence fields',()=>{const s=initialState(seed);const c=s.assets[0].controls[0];c.tracking='CASE-123';c.start='2026-11-01';c.updated='2026-11-28';c.documentation='evidence.pdf';const out=summaryCSV(s,'actions');assert.ok(out.includes('CASE-123'));assert.ok(out.includes('2026-11-01'));assert.ok(out.includes('2026-11-28'));const r=reportBundle(s,seed,context.today);assert.equal(r.summaries.actions[0].risk,25);assert.equal(r.summaries.inPlace.length,4);});
test('invalid mutations and malicious backup definitions rejected',()=>{const s=initialState(seed);assert.throws(()=>execute(s,{type:'createAssets',payload:{names:['Okay','']}},seed));assert.equal(s.assets.length,4);assert.throws(()=>execute(s,{type:'updateControl',payload:{assetId:s.assets[0].id,controlId:'A.5.1',changes:{impact:6}}},seed));const bad=structuredClone(s);bad.assets[0].controls[0].title='Tampered';assert.throws(()=>restoreState(bad,seed));});
test('legacy browser backups migrate to database state',()=>{const old={schemaVersion:1,activeId:'source',assessments:[{id:'source',name:'My earlier work',controls:structuredClone(seed.controls)}]};old.assessments[0].controls[0].owner='Ali';const s=restoreState(old,seed);assert.equal(s.schemaVersion,2);assert.equal(s.assets[0].controls.length,93);assert.equal(s.assets[0].controls[0].owner,'Ali');});
test('SQLite survives close/reopen, rejects stale revisions and rolls back invalid work',()=>{const dir=mkdtempSync(path.join(tmpdir(),'risk-db-test-'));const filename=path.join(dir,'test.sqlite');let store;try{store=new Store(filename,seed);const first=store.read();const command={type:'updateControl',payload:{assetId:first.state.assets[0].id,controlId:'A.5.1',changes:{owner:'Persistent owner'}}};store.apply(command,0,context);assert.throws(()=>store.apply(command,0,context),e=>e.status===409);assert.throws(()=>store.apply({type:'reportSettings',payload:{paper:'Invalid'}},1));assert.equal(store.read().revision,1);assert.equal(store.audit().length,1);store.close();store=new Store(filename,seed);assert.equal(store.read().state.assets[0].controls[0].owner,'Persistent owner');assert.equal(store.read().state.assets[0].controls[0].updated,context.today);assert.equal(store.read().revision,1);}finally{store?.close();rmSync(filename,{force:true});for(const suffix of ['-wal','-shm'])rmSync(filename+suffix,{force:true});/* empty test directory retained */}});
test('API state, command, reports, backup/restore and request boundaries',async()=>{const store=new Store(':memory:',seed);const req=(route,body,origin='http://127.0.0.1:4173')=>new Request('http://127.0.0.1:4173/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Risk-Request':'1',Origin:origin},...(body?{body:JSON.stringify(body)}:{})});try{assert.equal((await api(req('state'),store)).status,200);let r=await api(req('command',{revision:0,command:{type:'createAssets',payload:{names:['API Test']}}}),store);assert.equal(r.status,200);const result=await r.json();assert.equal(result.state.assets.length,5);r=await api(req('reports'),store);assert.equal((await r.json()).dashboard.totals.total,186);const backup=await(await api(req('backup'),store)).json();assert.equal((await api(req('restore',{revision:1,backup}),store)).status,200);assert.equal((await api(req('command',{revision:0,command:{type:'cleanTemplate'}}),store)).status,409);assert.equal((await api(req('state',null,'https://untrusted.example'),store)).status,403);assert.equal((await api(new Request('http://127.0.0.1:4173/api/command',{method:'POST',body:'{}'}),store)).status,400);}finally{store.close();}});

test('dashboard percentages use applicable controls and handle an empty denominator',()=>{
 const s=initialState(seed);
 const totals=dashboard(s,context.today).totals;
 assert.deepEqual([totals.inPlacePercent,totals.validatedPercent,totals.openPercent],[4.3,0,95.7]);
 for(const asset of s.assets)asset.included=false;
 assert.equal(dashboard(s,context.today).totals.openPercent,0);
});
test('in-place summary keeps closure separate from last update',()=>{
 const s=initialState(seed);
 const header=summaryCSV(s,'inPlace').split('\r\n')[0];
 assert.ok(header.includes('"dateClosed","due","updated"'));
});

test('evidence follows its unit and control through upload, download and backup restore',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'risk-evidence-'));
 const store=new Store(path.join(dir,'first.sqlite'),seed);
 const copyDir=mkdtempSync(path.join(tmpdir(),'risk-restore-'));
 const copy=new Store(path.join(copyDir,'second.sqlite'),seed);
 try{
  const unit=store.read().state.assets[0];
  const payload={assetId:unit.id,controlId:unit.controls[0].id,changes:{},file:{name:'review.pdf',data:Buffer.from('example evidence').toString('base64')}};
  const saved=store.apply({type:'updateControl',payload},0);
  const ref=saved.state.assets[0].controls[0].attachments[0];
  const backup=await (await api(new Request('http://localhost/api/backup'),store)).json();
  copy.restore(backup,0);
  const response=await api(new Request('http://localhost/api/evidence/'+ref.hash),copy);
  assert.equal(response.status,200);
  assert.equal(await response.text(),'example evidence');
  assert.equal(copy.read().state.assets[0].controls[0].attachments[0].name,'review.pdf');
 }finally{store.close();copy.close();rmSync(dir,{recursive:true,force:true});rmSync(copyDir,{recursive:true,force:true});}
});
