import assert from 'node:assert/strict';
import { localWrangler } from './tests/local-wrangler.js';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { projectsApi, tasksApi } from '../my-app/src/services/d1-client.js';

const dir = mkdtempSync(join(tmpdir(), 'taskflow-'));
const file = join(dir, 'test.sqlite');
const origin = 'http://localhost:5173';
const originalFetch = globalThis.fetch;
const local = process.argv.includes('--wrangler') ? localWrangler(dir) : null;
let thread;
function start(init = false) {
  if (local) return local.start(init);
  thread = new Worker(new URL('./tests/sqlite-worker.js', import.meta.url), { workerData: { file, init } });
}
async function stop() {
  if (local) return local.stop();
  const exited = once(thread, 'exit');
  thread.postMessage({});
  assert.equal((await exited)[0], 0);
  thread = undefined;
}
// Sequential calls only. No HTTP traffic or production credentials.
globalThis.fetch = async (path, options = {}) => {
  if (local) return originalFetch(local.url(path), { ...options, redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!thread) throw new TypeError('Failed to fetch');
  const result = once(thread, 'message');
  thread.postMessage({ url: new URL(path, 'http://localhost:8787').href, options });
  const [r] = await result;
  return new Response(r.body || null, r);
};
async function check(method, path, expected, value) {
  const body = typeof value === 'string' ? value : JSON.stringify(value);
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const r = await fetch('/api/' + path, { method, body, headers });
  const text = await r.text();
  assert.equal(r.status, expected, method + ' ' + path + ' ' + text);
  if (expected === 204) assert.equal(text, '');
  const data = text ? JSON.parse(text) : {};
  if (expected >= 400) assert.ok(data.error);
  if (method === 'OPTIONS') {
    assert.equal(r.headers.get('access-control-allow-origin'), origin);
    assert.match(r.headers.get('access-control-allow-methods'), /DELETE/);
  }
  console.log(method, path, r.status, text);
  return data;
}
try {
  await start(true);
  assert.equal((await check('GET','health',200)).database, 'connected');
  const { data:p } = await check('POST','projects',201,{name:'Навчальний проєкт'});
  assert.match(p.id,/^[a-f0-9-]{36}$/);
  assert.deepEqual((await check('GET','projects/'+p.id,200)).data,p);
  const { data:t } = await check('POST','tasks',201,{title:'Перевірка D1',projectId:p.id});
  assert.equal(t.projectId,p.id);
  const task = 'tasks/'+t.id;
  const changed = (await check('PUT',task,200,{...t,status:'done',priority:'high'})).data;
  assert.equal(changed.status,'done');
  assert.equal(changed.priority,'high');
  await projectsApi.update(p.id,{name:'КП 2-13'});
  await stop();
  await start();
  assert.deepEqual((await check('GET','tasks',200)).data,[changed]);
  assert.equal((await projectsApi.get(p.id)).name,'КП 2-13');
  await check('POST','tasks',400,{title:' '});
  await check('POST','tasks',400,{title:'X',status:'invalid'});
  assert.equal((await check('POST','tasks',400,{title:'X',projectId:'missing'})).error,'Project not found');
  await check('GET','tasks/nonexistent',404);
  await check('DELETE','projects/'+p.id,204);
  assert.equal((await check('GET',task,200)).data.projectId,null);
  assert.deepEqual((await check('GET','tasks?status=done&q=D1&limit=1',200)).data.map(x=>x.id),[t.id]);
  assert.equal((await check('GET','tasks?status=todo',200)).data.length,0);
  assert.equal((await check('GET','tasks?q=missing',200)).data.length,0);
  assert.equal((await check('GET','tasks?offset=1',200)).data.length,0);
  assert.deepEqual((await check('GET','statistics',200)).data,[{status:'done',count:1}]);
  for (const query of ['limit=101','offset=-1','status=invalid']) await check('GET','tasks?'+query,400);
  await check('DELETE',task,204);
  await check('GET',task,404);
  await check('DELETE',task,404);
  await check('POST','tasks',400,'{');
  await check('OPTIONS','tasks',204);
  await stop();
  if (local) local.verifyEmpty();
  else {
    const db = new DatabaseSync(file,{readOnly:true});
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n,0);
    db.close();
  }
  await assert.rejects(tasksApi.list(),/Немає зв’язку/);
  await start();
  assert.deepEqual(await tasksApi.list(),[]);
  console.log(local ? 'PASS — Wrangler, локальна D1 та відновлення клієнта' : 'PASS — SQLite, перезапуск потоку та відновлення API-клієнта');
} finally {
  globalThis.fetch = originalFetch;
  if (local) await local.stop();
  if (thread) await thread.terminate();
  rmSync(dir,{recursive:true,force:true});
}
