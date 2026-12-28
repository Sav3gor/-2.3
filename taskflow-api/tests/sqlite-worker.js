// Run the real handler in a separate thread, with a small SQLite adapter for D1.
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';

const db = new DatabaseSync(workerData.file);
db.exec('PRAGMA foreign_keys = ON');
if (workerData.init) db.exec(readFileSync(new URL('../migrations/0001_initial.sql', import.meta.url), 'utf8'));
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      first: () => statement.get(...args),
      all: () => ({ results: statement.all(...args) }),
      run: () => ({ meta: statement.run(...args) }),
    };
  },
};
parentPort.on('message', async ({url, options}) => {
  if (!url) {
    db.close();
    parentPort.close();
    return;
  }
  const r = await worker.fetch(new Request(url, options), { DB });
  parentPort.postMessage({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
});
