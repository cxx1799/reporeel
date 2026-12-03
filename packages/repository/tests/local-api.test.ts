import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localRequest,getJob } from '../../../apps/web/server/repositories';
test('local API rejects foreign hosts and cross-origin browser requests',()=>{
 assert.doesNotThrow(()=>localRequest(new Request('http://127.0.0.1:3001/api/repositories',{headers:{host:'127.0.0.1:3001',origin:'http://127.0.0.1:3001'}})));
 assert.throws(()=>localRequest(new Request('http://evil.test/api/repositories',{headers:{host:'evil.test'}})),/本机/);
 assert.throws(()=>localRequest(new Request('http://localhost:3001/api/repositories',{headers:{host:'localhost:3001',origin:'https://evil.test'}})),/其他网站/);
});
test('job IDs cannot escape the storage directory',async()=>{
 await assert.rejects(getJob('../../.env'),/任务 ID/);
});
