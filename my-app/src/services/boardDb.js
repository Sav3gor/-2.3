import { openDB } from 'idb';
let database;
function connect() {
  return (database ??= openDB('taskflow-board-v12', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots', { keyPath: 'owner' });
      const queue = db.createObjectStore('outbox', {
        keyPath: ['owner', 'taskId'],
      });
      queue.createIndex('owner', 'owner');
    },
  }));
}
const stores = ['snapshots', 'outbox'];
export async function readBoard(owner) {
  const tx = (await connect()).transaction(stores);
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').index('owner').getAll(owner),
  ]);
  return { cards: snapshot?.cards ?? [], pending };
}
export async function enqueue(owner, card, status) {
  const edit = {
    owner,
    taskId: card.id,
    title: card.title,
    version: card.status_version,
    status,
    key: crypto.randomUUID(),
    issue: null,
  };
  await (await connect()).add('outbox', edit);
  return edit;
}
// A late response must never delete a newer operation on this card.
export async function settle(owner, decisions, cards) {
  const tx = (await connect()).transaction(stores, 'readwrite');
  const out = tx.objectStore('outbox');
  if (cards) await tx.objectStore('snapshots').put({ owner, cards });
  for (const { edit, issue, issueStatus } of decisions) {
    const id = [owner, edit.taskId];
    const current = await out.get(id);
    if (current?.key !== edit.key) continue;
    if (issue) await out.put({ ...current, issue, issueStatus });
    else await out.delete(id);
  }
  await tx.done;
}
