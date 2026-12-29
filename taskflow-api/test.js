import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localWrangler } from './tests/local-wrangler.js';
const dir = mkdtempSync(join(tmpdir(), 'k14-'));
const server = localWrangler(dir);
async function check(n, method, path, status, token, data) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(server.url('/api/' + path), {
    method,
    headers,
    body: JSON.stringify(data),
    redirect: 'error',
  });
  console.log(
    n,
    method,
    path
      .split('/')
      .map((x) => (x.length === 36 ? ':id' : x))
      .join('/'),
    res.status,
  );
  assert.equal(res.status, status);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  return res.json();
}
try {
  await server.start(true);
  const a = { email: 'test-a@example.test', password: crypto.randomUUID() };
  const b = { ...a, email: 'test-b@example.test' };
  const first = await check(1, 'POST', 'auth/register', 201, null, a);
  assert.ok(first.token && !first.user.password_hash);
  await check(2, 'POST', 'auth/register', 409, null, a);
  await check(3, 'POST', 'auth/login', 401, null, {
    ...a,
    password: crypto.randomUUID(),
  });
  const { token: A } = await check(4, 'POST', 'auth/login', 200, null, a);
  await check(5, 'GET', 'tasks', 401);
  assert.equal((await check(6, 'GET', 'auth/me', 200, A)).email, a.email);
  const { token: B, user } = await check(
    'B',
    'POST',
    'auth/register',
    201,
    null,
    b,
  );
  const p = await check(7, 'POST', 'projects', 201, A, {
    name: 'Навчання',
    owner_id: user.id,
  });
  assert.equal(p.owner_id, first.user.id);
  const payload = {
    title: 'Перевірка',
    description: 'D1',
    priority: 'medium',
    status: 'todo',
    project_id: p.id,
    owner_id: user.id,
  };
  const t = await check(7, 'POST', 'tasks', 201, A, payload);
  assert.equal(t.owner_id, first.user.id);
  assert.equal(t.project_id, p.id);
  const path = 'tasks/' + t.id;
  const project = 'projects/' + p.id;
  assert.deepEqual(await check(8, 'GET', 'tasks', 200, B), []);
  await check(9, 'GET', path, 404, B);
  await check(10, 'PUT', path, 404, B, { ...payload, project_id: null });
  await check(11, 'DELETE', path, 404, B);
  await check(12, 'POST', 'tasks', 404, B, payload);
  const edited = await check(13, 'PUT', path, 200, A, {
    ...payload,
    status: 'done',
    priority: 'high',
  });
  assert.equal(edited.priority, 'high');
  assert.equal(edited.owner_id, first.user.id);
  await check(14, 'DELETE', project, 409, A);
  for (const method of ['GET', 'PUT', 'DELETE'])
    await check(
      '+',
      method,
      project,
      404,
      B,
      method === 'PUT' ? { name: 'Other' } : undefined,
    );
  assert.deepEqual(await check('+', 'GET', 'statistics', 200, B), []);
  await check('+', 'PUT', project, 200, A, { name: 'Змінений' });
  await check('+', 'DELETE', path, 200, A);
  await check('+', 'GET', path, 404, A);
  await check('+', 'DELETE', project, 200, A);
  await check(15, 'POST', 'auth/logout', 200, A);
  await check(16, 'GET', 'auth/me', 401, A);
  await check(17, 'GET', 'tasks', 401, 'f'.repeat(64));
  for (let i = 0; i < 4; i++)
    await check('+', 'POST', 'auth/login', i === 3 ? 429 : 401, null, {
      ...a,
      password: crypto.randomUUID(),
    });
  await server.stop();
  const [summary] = server.sql(`SELECT COUNT(DISTINCT salt) salts,
    COUNT(DISTINCT password_hash) hashes FROM users`);
  assert.equal(summary.salts, 2);
  assert.equal(summary.hashes, 2);
  server.sql('UPDATE sessions SET expires_at=0');
  server.sql(
    "INSERT INTO projects (id,name,createdAt,updatedAt) VALUES ('legacy','Previous',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
  );
  await server.start(false);
  await check('+', 'GET', 'auth/me', 401, B);
  const again = await check('+', 'POST', 'auth/login', 200, null, b);
  assert.deepEqual(await check('+', 'GET', 'projects', 200, again.token), []);
  await check('+', 'GET', 'projects/legacy', 404, again.token);
  console.log(
    'PASS 1–17 + ownership, project CRUD, priority, logout, throttle',
  );
} finally {
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
}
