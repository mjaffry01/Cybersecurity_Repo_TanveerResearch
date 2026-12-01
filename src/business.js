import {profiles,STATUSES,scoreFields,score,today,dayDiff,isOpen,inPlace,summarize,validateBackup} from './model.js';
export const editable=['status','action','comments','impact','threat','vulnerability','effectiveness','threatReference','owner','completed','due','documentation','start','sample','tracking'];
const textFields=['action','comments','threatReference','owner','completed','documentation','sample','tracking'];
const clone=x=>structuredClone(x);
const fail=m=>{throw new Error(m);};
export function validateControl(c,library){
 const source=library.find(x=>x.id===c.id);
 if(!source||c.title!==source.title||c.procedure!==source.procedure||c.area!==source.area)fail('Unknown or changed requirement definition.');
 if(!STATUSES.includes(c.status))fail('Choose a configured status.');
 for(const k of scoreFields)if(c[k]!==null&&(!Number.isInteger(c[k])||c[k]<-1||c[k]>5))fail('Scores must be blank or an integer from -1 to 5.');
 for(const k of textFields)if(typeof c[k]!=='string'||c[k].length>30000)fail('Invalid '+k+' text.');
 for(const k of ['updated','due','start'])if(typeof c[k]!=='string'||(c[k]&&(!/^\d{4}-\d{2}-\d{2}$/.test(c[k])||!Number.isFinite(Date.parse(c[k]))||new Date(c[k]).toISOString().slice(0,10)!==c[k])))fail('Invalid '+k+' date.');
 return c;
}
export function initialState(seed){return {schemaVersion:2,assets:Object.keys(seed.areas).map(area=>({id:'source-'+area,name:seed.controls.find(c=>c.area===area).sourceSheet,included:true,archived:false,controls:clone(seed.controls.filter(c=>c.area===area))})),template:clone(seed.template),reportSettings:{paper:'A3',orientation:'Landscape',chartsPerRow:3}};}
export function validateState(data,seed){
 if(data?.schemaVersion!==2||!Array.isArray(data.assets)||data.assets.length>100||!Array.isArray(data.template)||!data.template.length||data.template.length>seed.controls.length)fail('Invalid assessment database format.');
 const ids=new Set(),names=new Set();
 const checkControls=controls=>{const seen=new Set();if(!Array.isArray(controls)||!controls.length||controls.length>93)fail('Invalid control list.');for(const c of controls){validateControl(c,seed.controls);if(seen.has(c.id))fail('Duplicate control.');seen.add(c.id);}};
 for(const a of data.assets){if(typeof a.id!=='string'||!/^[\w.-]{1,100}$/.test(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>100||names.has(a.name.trim().toLowerCase())||typeof a.included!=='boolean'||typeof a.archived!=='boolean')fail('Invalid or duplicated assessment unit.');ids.add(a.id);names.add(a.name.trim().toLowerCase());checkControls(a.controls);}
 checkControls(data.template);
 const s=data.reportSettings;if(!s||!Object.hasOwn(profiles,s.profile??'current')||!['A4','A3','Letter'].includes(s.paper)||!['Portrait','Landscape'].includes(s.orientation)||![1,2,3,4].includes(s.chartsPerRow))fail('Invalid report settings.');
 return data;
}
export function restoreState(value,seed){
 if(value.schemaVersion===1){const old=validateBackup(value,seed);return validateState({...initialState(seed),assets:old.assessments.map((a,i)=>({id:'legacy-'+i,name:a.name+' (import '+(i+1)+')',included:true,archived:false,controls:a.controls}))},seed);}
 return validateState(value.state??value,seed);
}
export const activeAssets=s=>s.assets.filter(a=>!a.archived&&a.included);
export function collect(s,filter='AllValues',assetId='all'){
 return activeAssets(s).filter(a=>assetId==='all'||a.id===assetId).flatMap(a=>a.controls.filter(c=>filter==='NotInPlace'?isOpen(c):filter==='InPlace'?inPlace(c):true).map(c=>({...c,assetId:a.id,assetName:a.name,...score(c,s.reportSettings.profile)})));
}
export function matrixStatus(status){if(status.includes('Not In Place'))return 'No';if(status.includes('Evidence Pending'))return 'Pending';if(status.includes('In Place'))return 'Yes';if(status.includes('Not Applicable'))return 'N/A';return '—';}
export function requirementMatrix(s,seed){const assets=activeAssets(s);return {columns:assets.map(a=>({id:a.id,name:a.name})),rows:seed.controls.map(c=>({id:c.id,title:c.title,values:assets.map(a=>{const v=a.controls.find(x=>x.id===c.id);return v?matrixStatus(v.status):'—';})}))};}
function aggregate(controls,now,profile){
 const result={...summarize(controls,now,profile),onTrack:0,overdueRecent:0,overdueSevere:0,updatedRecent:0,updatedAging:0,updatedOld:0,updatedThisWeek:0,updatedThisMonth:0};
 const current=new Date(now+'T00:00:00Z');const sunday=new Date(current);sunday.setUTCDate(sunday.getUTCDate()-sunday.getUTCDay());
 for(const c of controls.filter(c=>c.status!=='Not Applicable')){
  if(isOpen(c)&&c.due){const diff=dayDiff(now,c.due);if(diff<=0)result.onTrack++;else if(diff>14)result.overdueSevere++;else result.overdueRecent++;}
  if(c.updated){const diff=dayDiff(now,c.updated);if(diff<14)result.updatedRecent++;else if(diff<=30)result.updatedAging++;else result.updatedOld++;
   if(c.updated.slice(0,7)===now.slice(0,7))result.updatedThisMonth++;
   const upd=new Date(c.updated+'T00:00:00Z');if(upd.getUTCFullYear()===current.getUTCFullYear()&&upd>=sunday&&upd<new Date(sunday.getTime()+7*86400000))result.updatedThisWeek++;
  }
 }
 for(const [field,count] of [['inPlacePercent',result.inPlace],['validatedPercent',result.validated],['openPercent',result.open]]){
  result[field]=result.applicable?Number((100*count/result.applicable).toFixed(2)):0;
 }
 return result;
}
export function dashboard(s,now=today()){return {asOf:now,rows:activeAssets(s).map(a=>({id:a.id,name:a.name,...aggregate(a.controls,now,s.reportSettings.profile)})),totals:aggregate(collect(s),now,s.reportSettings.profile)};}
export function charts(s,now=today()){return dashboard(s,now).rows.map(r=>({id:r.id,name:r.name,total:r.applicable,segments:[['Validated',r.validated],['In place (other)',r.inPlace-r.validated-r.pending],['Evidence pending',r.pending],['On track',r.onTrack],['Overdue 1–14 days',r.overdueRecent],['Overdue >14 days',r.overdueSevere],['Undated',r.undated]].map(([label,value])=>({label,value})).filter(x=>x.value)}));}
export function summaries(s){return {actions:collect(s,'NotInPlace'),inPlace:collect(s,'InPlace')};}
export function reportBundle(s,seed,now=today()){return {generatedAt:new Date().toISOString(),asOf:now,dashboard:dashboard(s,now),charts:charts(s,now),matrix:requirementMatrix(s,seed),summaries:summaries(s)};}
export function csvTable(headers,rows){const escape=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';return '\ufeff'+[headers,...rows].map(r=>r.map(escape).join(',')).join('\r\n');}
const commonSummaryColumns=[['assetName','Assessment unit'],['id','Requirement ID'],['title','Requirement'],['procedure','Testing procedure']];
export const summaryColumns={
 actions:[...commonSummaryColumns,['action','Action items'],['comments','Comments'],['owner','Assigned to'],['tracking','Tracking number'],['updated','Updated'],['due','Due date'],['start','Start date'],['risk','Residual risk']],
 inPlace:[...commonSummaryColumns,['status','Status'],['action','Action items'],['completed','Actions completed'],['documentation','Documentation'],['sample','Sample'],['comments','Comments'],['owner','Assigned to'],['tracking','Tracking number'],['dateClosed','Date closed'],['due','Due date'],['updated','Updated']]
};
export function summaryCSV(s,type){
 const rows=collect(s,type==='actions'?'NotInPlace':'InPlace');
 const columns=summaryColumns[type];
 return csvTable(columns.map(([key])=>key),rows.map(row=>columns.map(([key])=>row[key])));
}
export function execute(s,command,seed,context={}){
 const next=clone(s);const p=command.payload??{};const now=context.today??today();let message='';
 const getAsset=()=>next.assets.find(a=>a.id===p.assetId)??fail('Assessment unit not found.');
 switch(command.type){
 case 'updateControl':{const a=getAsset();if(a.archived)fail('Restore this unit before editing it.');const c=a.controls.find(c=>c.id===p.controlId)??fail('Control not found.');if(!p.changes||Object.keys(p.changes).some(k=>!editable.includes(k)))fail('Invalid control fields.');Object.assign(c,p.changes,{updated:now});validateControl(c,seed.controls);message='Control saved and all reports recalculated.';break;}
 case 'createAssets':{if(!Array.isArray(p.names)||!p.names.length||p.names.length>20)fail('Enter between 1 and 20 unit names.');const skipped=[];let created=0;for(let name of p.names){if(typeof name!=='string'||!name.trim()||name.trim().length>100)fail('Use a name from 1 to 100 characters.');name=name.trim();if(next.assets.some(a=>a.name.toLowerCase()===name.toLowerCase())){skipped.push(name);continue;}const id=context.id?.()??crypto.randomUUID();next.assets.push({id,name,included:true,archived:false,controls:clone(next.template)});created++;}message=created+' units created from the current template.'+(skipped.length?' Existing names skipped: '+skipped.join(', '):'');break;}
 case 'updateAsset':{const a=getAsset();if(typeof p.included==='boolean')a.included=p.included;if(typeof p.name==='string')a.name=p.name.trim();message='Unit configuration saved.';break;}
 case 'archiveAssets':{if(!Array.isArray(p.ids)||!p.ids.length)fail('Select at least one unit.');for(const id of p.ids){const a=next.assets.find(a=>a.id===id)??fail('Unit not found.');a.archived=true;}message='Selected units archived. They can be restored in Configuration.';break;}
 case 'restoreAsset':getAsset().archived=false;message='Assessment unit restored.';break;
 case 'cleanTemplate':next.template=next.template.slice(0,1);message='Template reduced to its first control block. Existing units are unchanged.';break;
 case 'populateTemplate':{const base=next.template[0];next.template=seed.controls.map(c=>{const record=clone(c);for(const k of [...editable,'updated'])record[k]=base[k];record.sourceSheet='Template';return record;});message='Template populated with '+next.template.length+' requirements using the first block’s defaults.';break;}
 case 'updateTemplate':{if(!p.changes||Object.keys(p.changes).some(k=>!editable.includes(k)))fail('Invalid template fields.');Object.assign(next.template[0],p.changes);validateControl(next.template[0],seed.controls);message='First block defaults saved. Populate Template applies them to every requirement.';break;}
 case 'reportSettings':next.reportSettings={...next.reportSettings,...p};message='Report layout saved.';break;
 default:fail('Unknown application command.');
 }
 validateState(next,seed);return {state:next,message};
}
