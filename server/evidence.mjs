import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export class Evidence {
 constructor(database){this.dir=path.join(path.dirname(database),'evidence');}
 pathFor(hash){
  if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid evidence identifier.');
  return path.join(this.dir,hash);
 }
 save(encoded){
  if(typeof encoded!=='string'||encoded.length>7*1024*1024)throw Error('Invalid evidence file.');
  const bytes=Buffer.from(encoded,'base64');
  if(!bytes.length||bytes.length>5*1024*1024||bytes.toString('base64')!==encoded)throw Error('Choose a nonempty file up to 5 MB.');
  const hash=createHash('sha256').update(bytes).digest('hex');
  mkdirSync(this.dir,{recursive:true});
  const temp=path.join(this.dir,randomUUID());
  try{writeFileSync(temp,bytes);renameSync(temp,this.pathFor(hash));}
  finally{rmSync(temp,{force:true});}
  return hash;
 }
 refs(state){return state.assets.flatMap(a=>a.controls.flatMap(c=>c.attachments??[]));}
 backup(snapshot){
  const evidence={};
  for(const ref of this.refs(snapshot.state))if(!Object.hasOwn(evidence,ref.hash))evidence[ref.hash]=readFileSync(this.pathFor(ref.hash)).toString('base64');
  return {...snapshot,evidence};
 }
 restore(state,files){
  const restored=new Set();
  for(const ref of this.refs(state)){
   this.pathFor(ref.hash);
   if(typeof ref.name!=='string'||!ref.name.trim()||ref.name.length>255||!Number.isFinite(Date.parse(ref.at)))throw Error('Invalid evidence metadata.');
   if(restored.has(ref.hash))continue;
   if(this.save(files?.[ref.hash])!==ref.hash)throw Error('Evidence checksum mismatch.');
   restored.add(ref.hash);
  }
 }
}
