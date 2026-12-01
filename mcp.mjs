import {createInterface} from 'node:readline';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from './server/store.mjs';
import {dashboard,collect,editable} from './src/business.js';

const root=dirname(fileURLToPath(import.meta.url));
const dir=resolve(process.env.RISK_DATA_DIR || resolve(root,'data'));
mkdirSync(dir,{recursive:true});
const store=new Store(resolve(dir,'risk-assessment.sqlite'),JSON.parse(readFileSync(resolve(root,'dist/seed.json'),'utf8')));
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const string={type:'string'};
const revision={type:'integer',minimum:0};
const tools=[
 {name:'dashboard',description:'Read assessment totals, unit IDs and current database revision.',inputSchema:schema()},
 {name:'find_controls',description:'Search included control records. Returns up to 25 records per page.',inputSchema:schema({query:string,offset:revision})},
 {name:'update_control',description:'Save changes to one assessment control at the specified revision. Editable fields: '+editable.join(', '),inputSchema:schema({assetId:string,controlId:string,revision,changes:{type:'object',minProperties:1}},['assetId','controlId','revision','changes'])}
];
let phase='new';
const send=x=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...x})+'\n');
const reject=(code,message)=>{throw Object.assign(new Error(message),{code});};
function call(name,args){
 const tool=tools.find(t=>t.name===name);
 if(!tool)reject(-32602,'Unknown tool');
 const {properties,required}=tool.inputSchema;
 if(!args||typeof args!=='object'||Array.isArray(args)||required.some(k=>!Object.hasOwn(args,k))||Object.keys(args).some(k=>!Object.hasOwn(properties,k)))reject(-32602,'Invalid arguments');
 for(const [k,v] of Object.entries(args)){
  const type=properties[k].type;
  if(type==='integer'?(!Number.isSafeInteger(v)||v<0):typeof v!==type||v===null||Array.isArray(v))reject(-32602,'Invalid '+k);
 }
 if(name==='update_control'){
  if(!Object.keys(args.changes).length)reject(-32602,'No changes supplied');
  const result=store.apply({type:'updateControl',payload:{assetId:args.assetId,controlId:args.controlId,changes:args.changes}},args.revision);
  return {revision:result.revision,message:result.message};
 }
 const {state,revision}=store.read();
 if(name==='dashboard')return {revision,...dashboard(state)};
 const hits=collect(state).filter(c=>[c.id,c.title,c.status,c.owner].join(' ').toLowerCase().includes((args.query||'').toLowerCase()));
 const start=args.offset||0;
 return {revision,total:hits.length,records:hits.slice(start,start+25),nextOffset:start+25<hits.length?start+25:null};
}
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 let msg,id=null;
 try{
  try{msg=JSON.parse(line);}catch{reject(-32700,'Parse error');}
  if(msg?.jsonrpc!=='2.0'||typeof msg.method!=='string')reject(-32600,'Invalid request');
  if(!Object.hasOwn(msg,'id')){if(msg.method==='notifications/initialized'&&phase==='starting')phase='ready';continue;}
  id=msg.id;
  if(typeof id!=='string'&&!Number.isSafeInteger(id)){id=null;reject(-32600,'Invalid request ID');}
  let result;
  if(msg.method==='initialize'){
   if(phase!=='new'||typeof msg.params?.protocolVersion!=='string')reject(-32602,'Invalid initialization');
   phase='starting';result={protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'risk-assessment',version:'2.1.0'}};
  }else if(msg.method==='ping')result={};
  else if(phase!=='ready')reject(-32002,'Initialize first');
  else if(msg.method==='tools/list')result={tools};
  else if(msg.method==='tools/call'){
   try{result={content:[{type:'text',text:JSON.stringify(call(msg.params?.name,msg.params?.arguments??{}))}]};}
   catch(e){if(e.code===-32602)throw e;result={isError:true,content:[{type:'text',text:e.message}]};}
  }else reject(-32601,'Unknown method');
  send({id,result});
 }catch(e){send({id,error:{code:Number.isInteger(e.code)?e.code:-32603,message:e.message}});}
}
store.close();
