export const STATUSES=['In Place - Validated','In Place - Validated*','In Place - Evidence Pending','Not In Place','Not In Place*','Not Applicable'];
export const scoreFields=['threat','vulnerability','effectiveness','impact'];
export const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
export const excelRound=x=>Math.sign(x)*Math.floor(Math.abs(x)+0.5);
export const profiles={current:'V3 worksheet',legacy:'Legacy decimal likelihood',switch:'VBA control effectiveness utility'};
export function score(c,profile='current'){
  if(['threat','vulnerability','effectiveness'].some(k=>typeof c[k]!=='number'))return {likelihood:null,risk:null,band:'Unscored',warning:''};
  const likelihood=c.effectiveness===0?(profile==='switch'?25:0):profile==='legacy'?excelRound(10*c.threat*c.vulnerability/c.effectiveness)/10:excelRound(c.threat*c.vulnerability/c.effectiveness);
  if(typeof c.impact!=='number')return {likelihood,risk:null,band:'Unscored',warning:''};
  const risk=excelRound(likelihood*c.impact);
  const warning=c.effectiveness===0?'Zero control effectiveness requires review. The selected formula determines the numeric result.':scoreFields.some(k=>c[k]===-1)?'N/A (-1) is included in the workbook arithmetic. Review this score before using it.':'';
  return {likelihood,risk,band:warning?'Review':risk<=6?'Low':risk<=15?'Medium':'High',warning};
}
export const isOpen=c=>c.status.startsWith('Not In Place');
export const inPlace=c=>c.status.startsWith('In Place');
export const validated=c=>c.status.startsWith('In Place - Validated');
export const dayDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
export function timing(c,now=today()){
  if(!isOpen(c))return 'Not open';
  if(!c.due)return 'Undated';
  const overdue=dayDiff(now,c.due);
  return overdue<=0?'On track':overdue>14?'Overdue >14 days':'Overdue 1–14 days';
}
export function summarize(controls,now=today(),profile){
  const applicable=controls.filter(c=>c.status!=='Not Applicable');
  return {total:controls.length,applicable:applicable.length,inPlace:applicable.filter(inPlace).length,validated:applicable.filter(validated).length,pending:applicable.filter(c=>c.status==='In Place - Evidence Pending').length,open:applicable.filter(isOpen).length,overdue:applicable.filter(c=>timing(c,now).startsWith('Overdue')).length,undated:applicable.filter(c=>timing(c,now)==='Undated').length,high:applicable.filter(c=>score(c,profile).band==='High').length,unscored:applicable.filter(c=>score(c,profile).band==='Unscored').length,review:applicable.filter(c=>score(c,profile).band==='Review').length};
}
export function blankControls(seed){return seed.controls.map(c=>({...c,status:'Not In Place',action:'',comments:'',updated:'',impact:null,threat:null,vulnerability:null,effectiveness:null,threatReference:'',owner:'',completed:'',due:'',documentation:'',start:'',sample:'',tracking:''}));}
export function csv(controls){
  const fields=['id','title','area','status','owner','due','start','tracking','action','completed','documentation','sample','comments','updated','threat','vulnerability','effectiveness','impact','likelihood','risk','band'];
  const escape=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
  return '\ufeff'+[fields,...controls.map(c=>{const row={...c,...score(c)};return fields.map(k=>row[k]);})].map(row=>row.map(escape).join(',')).join('\r\n');
}
export function validateBackup(value,seed){
  if(value?.schemaVersion!==1||!Array.isArray(value.assessments)||value.assessments.length<1||value.assessments.length>100)throw Error('This is not a supported assessment backup.');
  const ids=new Set();
  for(const a of value.assessments){
    if(typeof a.id!=='string'||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>200||a.controls?.length!==seed.controls.length)throw Error('Invalid assessment or control count.');ids.add(a.id);
    const seen=new Set();
    for(const c of a.controls){
      const original=seed.controls.find(x=>x.id===c.id);
      if(!original||seen.has(c.id)||c.title!==original.title||c.area!==original.area||c.procedure!==original.procedure||!STATUSES.includes(c.status))throw Error('Unknown or duplicated control, or invalid status.');seen.add(c.id);
      for(const k of scoreFields)if(c[k]!==null&&(!Number.isInteger(c[k])||c[k]<-1||c[k]>5))throw Error('Scores must be blank or an integer from -1 to 5.');
      for(const k of ['owner','action','comments','completed','documentation','sample','tracking','threatReference'])if(typeof c[k]!=='string'||c[k].length>30000)throw Error('Invalid text field.');
      for(const k of ['updated','start','due'])if(typeof c[k]!=='string'||(c[k]&&(!/^\d{4}-\d{2}-\d{2}$/.test(c[k])||!Number.isFinite(Date.parse(c[k]))||new Date(c[k]).toISOString().slice(0,10)!==c[k])))throw Error('Invalid date.');
    }
  }
  if(!ids.has(value.activeId))throw Error('Missing active assessment.');
  return {...value,assessments:value.assessments.map(a=>({...a,history:[]}))};
}
