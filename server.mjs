import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from './server/store.mjs';
import {api} from './server/api.mjs';
const base=path.dirname(fileURLToPath(import.meta.url)),root=path.join(base,'dist');
const dataDir=process.env.RISK_DATA_DIR?path.resolve(process.env.RISK_DATA_DIR):path.join(base,'data');
await mkdir(dataDir,{recursive:true});
const seed=JSON.parse(await readFile(path.join(root,'seed.json'),'utf8'));
const store=new Store(path.join(dataDir,'risk-assessment.sqlite'),seed);
let port=Number(process.env.PORT||4173);
const server=http.createServer(async(req,res)=>{
 try{
  const host=req.headers.host;if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)){res.writeHead(403);return res.end('Localhost only');}
  const url=new URL(req.url,'http://'+host);
  if(url.pathname.startsWith('/api/')){let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>(url.pathname==='/api/restore'?256:8)*1024*1024){res.writeHead(413);return res.end('Request too large');}chunks.push(chunk);}const request=new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});const reply=await api(request,store);res.writeHead(reply.status,Object.fromEntries(reply.headers));return res.end(Buffer.from(await reply.arrayBuffer()));}
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end('Method not allowed');}
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+path.sep))throw Error('Not found');
  const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'})[path.extname(file)]||'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404);res.end('Not found');}
});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port 4173 is in use. Close the older app window and restart.':e.message);store.close();process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{port=server.address().port;console.log('Cyber Risk Assessment\nOpen http://127.0.0.1:'+port+'\nDatabase: '+path.join(dataDir,'risk-assessment.sqlite'));if(process.argv.includes('--open')&&process.platform==='win32')import('node:child_process').then(({spawn})=>spawn('explorer.exe',['http://127.0.0.1:'+port+'/'],{windowsHide:true}));});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
