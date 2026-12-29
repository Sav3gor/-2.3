import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { enqueue, readBoard, settle } from '../src/services/boardDb.js';
import { isStatusConflict } from '../src/services/statusConflict.js';

const old = 'Статус змінився в іншій вкладці.';

test('numeric 409 takes precedence over message text', () => {
  assert.equal(isStatusConflict({ issueStatus: 409, issue: 'Conflict' }), true);
  assert.equal(isStatusConflict({ issueStatus: '409', issue: old }), false);
});

test('404 and unsent edits are not conflicts', () => {
  assert.equal(isStatusConflict({ issueStatus: 404, issue: old }), false);
  assert.equal(isStatusConflict({ issue: null }), false);
});

test('legacy messages with and without a code', () => {
  assert.equal(isStatusConflict({ issue: old }), true);
  assert.equal(isStatusConflict({ issue: '409 · ' + old }), true);
  assert.equal(isStatusConflict({ issue: '404 · Завдання більше недоступне.' }), false);
});

test('outbox count changes after each decision', async () => {
  const owner = 'a';
  async function counts(total, conflicts) {
    const { pending } = await readBoard(owner);
    assert.equal(pending.length, total);
    assert.equal(pending.filter(isStatusConflict).length, conflicts);
  }
  const edits = [];
  for (const id of ['one', 'two']) {
    edits.push(await enqueue(owner, { id, title: id, status_version: 0 }, 'done'));
  }
  await counts(2, 0);
  await settle(owner, edits.map(edit => ({ edit, issueStatus: 409, issue: 'Conflict' })));
  await counts(2, 2);
  await settle(owner, [{ edit: edits[0] }]);
  await counts(1, 1);
  await settle(owner, [{ edit: edits[1] }]);
  await counts(0, 0);
});
