import {Evidence} from './evidence.mjs';
import {DatabaseSync} from 'node:sqlite';
import {initialState,validateState,restoreState,execute} from '../src/business.js';
export class Store{
 constructor(filename,seed){this.evidence=new Evidence(filename);this.seed=seed;this.db=new DatabaseSync(filename);this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, content TEXT NOT NULL); CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, operation TEXT NOT NULL, detail TEXT NOT NULL, previous_content TEXT NOT NULL);');if(!this.db.prepare('SELECT id FROM workspace WHERE id=1').get())this.db.prepare('INSERT INTO workspace VALUES(1,0,?)').run(JSON.stringify(validateState(initialState(seed),seed)));}
 read(){const r=this.db.prepare('SELECT revision,content FROM workspace WHERE id=1').get();return {revision:r.revision,state:JSON.parse(r.content)};}
 apply(command,expectedRevision,context={}){return this.transact(expectedRevision,command.type,previous=>{
  const result=execute(previous,command,this.seed,context);
  const file=command.payload?.file;
  if(command.type==='updateControl' && file){
   if(typeof file.name!=='string'||!file.name.trim()||file.name.length>255)throw Error('Invalid filename.');
   const c=result.state.assets.find(a=>a.id===command.payload.assetId).controls.find(c=>c.id===command.payload.controlId);
   const hash=this.evidence.save(file.data);
   (c.attachments??=[]).push({name:file.name,hash,at:new Date().toISOString()});
  }
  return result;
 });}
 restore(value,revision){const next=restoreState(value,this.seed);this.evidence.restore(next,value.evidence);return this.transact(revision,'restoreBackup',()=>({state:next,message:'Backup restored to the database.'}));}
 transact(revision,operation,change){this.db.exec('BEGIN IMMEDIATE');try{const prior=this.read();if(!Number.isInteger(revision)||revision!==prior.revision){const e=new Error('Another tab changed this assessment. Reload before saving. Your unsaved fields are still visible.');e.status=409;throw e;}const result=change(prior.state);validateState(result.state,this.seed);this.db.prepare('INSERT INTO audit(at,operation,detail,previous_content) VALUES(?,?,?,?)').run(new Date().toISOString(),operation,result.message,JSON.stringify(prior.state));this.db.prepare('UPDATE workspace SET revision=?, content=? WHERE id=1').run(revision+1,JSON.stringify(result.state));this.db.exec('COMMIT');return {revision:revision+1,state:result.state,message:result.message};}catch(e){this.db.exec('ROLLBACK');throw e;}}
 audit(){return this.db.prepare('SELECT id,at,operation,detail FROM audit ORDER BY id DESC LIMIT 100').all();}
 close(){this.db.close();}
}
