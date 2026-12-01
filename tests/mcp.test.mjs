import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('MCP subprocess negotiates, lists tools, reads, writes, rejects stale saves and persists',()=>{
 const dir=mkdtempSync(join(tmpdir(),'mcp-risk-'));
 const update={assetId:'source-A.5',controlId:'A.5.1',revision:0,changes:{owner:'MCP fixture'}};
 const messages=[['initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'acceptance',version:'1'}}],['notifications/initialized'],['tools/list'],['tools/call',{name:'dashboard'}],['tools/call',{name:'find_controls',arguments:{query:'A.5.1'}}],['tools/call',{name:'update_control',arguments:update}],['tools/call',{name:'update_control',arguments:update}]];
 function run(seq){const input=seq.map(([method,params],i)=>JSON.stringify({jsonrpc:'2.0',...(method.startsWith('notifications/')?{}:{id:i}),method,params})).join('\n')+'\n';const p=spawnSync(process.execPath,['mcp.mjs'],{input,encoding:'utf8',env:{...process.env,RISK_DATA_DIR:dir}});assert.equal(p.status,0,p.stderr);return p.stdout.trim().split('\n').map(JSON.parse);}
 const responses=run(messages);assert.equal(responses[0].result.protocolVersion,'2025-11-25');assert.equal(responses[1].result.tools.length,3);
 const payload=r=>JSON.parse(r.result.content[0].text);
 assert.equal(payload(responses[2]).totals.total,93);assert.ok(payload(responses[3]).records.length);assert.equal(payload(responses[4]).revision,1);assert.equal(responses[5].result.isError,true);
 assert.equal(payload(run(messages.slice(0,5))[3]).records[0].owner,'MCP fixture');
});
