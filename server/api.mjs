import {readFileSync} from 'node:fs';
import {reportBundle} from '../src/business.js';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function api(request,store){
 const url=new URL(request.url);
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))return json({error:'This local edition accepts localhost requests only.'},403);
 const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return json({error:'Cross-origin access is not allowed.'},403);
 try{
  if(request.method==='GET'&&url.pathname.startsWith('/api/evidence/')){
   const hash=url.pathname.split('/').pop();
   const ref=store.evidence.refs(store.read().state).find(f=>f.hash===hash);
   if(!ref)return json({error:'Evidence unavailable.'},404);
   return new Response(readFileSync(store.evidence.pathFor(hash)),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(request.method==='GET'&&url.pathname==='/api/state')return json(store.read());
  if(request.method==='GET'&&url.pathname==='/api/reports'){const value=store.read();return json({...reportBundle(value.state,store.seed),revision:value.revision});}
  if(request.method==='GET'&&url.pathname==='/api/audit')return json(store.audit());
  if(request.method==='GET'&&url.pathname==='/api/backup')return json({...store.evidence.backup(store.read()),exportedAt:new Date().toISOString()});
  if(request.method!=='POST')return json({error:'Route not found.'},404);
  if(request.headers.get('x-risk-request')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Expected a JSON application request.'},400);
  const text=await request.text();if(Buffer.byteLength(text)>(url.pathname==='/api/restore'?256:8)*1024*1024)return json({error:'Request exceeds 8 MB.'},413);const body=JSON.parse(text);
  if(url.pathname==='/api/command')return json(store.apply(body.command,body.revision));
  if(url.pathname==='/api/restore')return json(store.restore(body.backup,body.revision));
  return json({error:'Route not found.'},404);
 }catch(e){return json({error:e.message},e.status??400);}
}
