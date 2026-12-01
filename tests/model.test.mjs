import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {score,excelRound,summarize,timing,blankControls,validateBackup,csv} from '../src/model.js';
const seed=JSON.parse(readFileSync(new URL('../src/seed.json',import.meta.url)));
test('all 93 imported calculations match Excel cached values',()=>{assert.equal(seed.controls.length,93);for(const c of seed.controls){assert.equal(score(c).likelihood,c.originalLikelihood,c.id+' likelihood');assert.equal(score(c).risk,c.originalRisk,c.id+' residual');}});
test('summary matches workbook source counts',()=>{const s=summarize(seed.controls,'2026-11-28');assert.equal(s.applicable,93);assert.equal(s.inPlace,4);assert.equal(s.validated,0);assert.equal(s.open,89);assert.equal(s.pending,4);});
test('rounding and score boundaries',()=>{assert.equal(excelRound(0.5),1);assert.equal(excelRound(-0.5),-1);assert.equal(score({threat:3,vulnerability:3,effectiveness:2,impact:5}).risk,25);assert.equal(score({threat:2,vulnerability:3,effectiveness:1,impact:1}).band,'Low');assert.equal(score({threat:3,vulnerability:5,effectiveness:1,impact:1}).band,'Medium');assert.equal(score({threat:4,vulnerability:4,effectiveness:1,impact:1}).band,'High');});
test('zero, N/A and blanks never masquerade as low risk',()=>{assert.equal(score({threat:5,vulnerability:5,effectiveness:0,impact:5}).band,'Review');assert.equal(score({threat:-1,vulnerability:5,effectiveness:2,impact:5}).band,'Review');assert.equal(score({threat:null,vulnerability:5,effectiveness:2,impact:5}).band,'Unscored');});
test('due date boundaries and pending-evidence scope match VBA',()=>{const c={status:'Not In Place',due:'2026-11-14'};assert.equal(timing(c,'2026-11-28'),'Overdue 1–14 days');assert.equal(timing({...c,due:'2026-11-13'},'2026-11-28'),'Overdue >14 days');assert.equal(timing({...c,due:'2026-11-28'},'2026-11-28'),'On track');assert.equal(timing({...c,due:''},'2026-11-28'),'Undated');assert.equal(timing({...c,status:'In Place - Evidence Pending'},'2026-11-28'),'Not open');});
test('N/A excluded from summary and new assessments have blank scores',()=>{const c=blankControls(seed);assert.equal(c.length,93);assert.equal(summarize(c).unscored,93);c[0].status='Not Applicable';assert.equal(summarize(c).applicable,92);assert.equal(seed.controls[0].impact,5);});
test('backup round trip and schema tampering rejection',()=>{const data={schemaVersion:1,activeId:'source',assessments:[{id:'source',name:'Test',controls:structuredClone(seed.controls)}]};assert.equal(validateBackup(data,seed).assessments[0].controls.length,93);data.assessments[0].controls[0].threat=99;assert.throws(()=>validateBackup(data,seed));data.assessments[0].controls[0].threat=5;data.assessments[0].controls[1].id=data.assessments[0].controls[0].id;assert.throws(()=>validateBackup(data,seed));});
test('CSV escapes formulas, quotes, commas and multiline fields',()=>{const out=csv([{...seed.controls[0],owner:'=HYPERLINK("x")',comments:'hello,\nworld'}]);assert.ok(out.includes("'="));assert.ok(out.includes('"hello,\nworld"'));assert.ok(out.includes('""x""'));});

test('all VBA scoring profiles calculate likelihood before impact and preserve their zero rules',()=>{
 const control={threat:5,vulnerability:2,effectiveness:3,impact:null};
 for(const [profile,likelihood] of [['current',3],['legacy',3.3],['switch',3]]){
  assert.equal(score(control,profile).likelihood,likelihood);
  assert.equal(score(control,profile).risk,null);
  assert.equal(score({...control,impact:5},profile).risk,excelRound(likelihood*5));
  assert.equal(score({...control,effectiveness:0},profile).likelihood,profile==='switch'?25:0);
 }
});
