import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

// Separate temporary persistence directory. Never use --remote.
export function localWrangler(dir) {
  const bin = './node_modules/.bin/wrangler';
  const persistence = ['--local', '--persist-to', dir];
  const run = (...args) => execFileSync(bin, ['d1', ...args, ...persistence], {encoding:'utf8'});
  let server, base;
  async function start(init) {
    if (init) console.log(run('migrations','apply','taskflow-db'));
    const probe = createServer();
    probe.listen(0,'127.0.0.1');
    await once(probe,'listening');
    const port = String(probe.address().port);
    await new Promise(resolve => probe.close(resolve));
    base = 'http://127.0.0.1:' + port;
    server = spawn(bin, ['dev','--ip','127.0.0.1','--port',port,...persistence],
      {stdio:['ignore','inherit','inherit'], detached:true});
    for (let i=0;i<100;i++) {
      if (server.exitCode !== null) throw Error('Wrangler завершив роботу');
      const res = await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null);
      if (res?.ok && (await res.json()).database === 'connected') return;
      await delay(250);
    }
    throw Error('Локальний Worker не відповідає');
  }
  async function stop() {
    if (!server) return;
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server,'exit');
      process.kill(-server.pid,'SIGTERM');
      await exited;
    }
    server = undefined;
  }
  function verifyEmpty() {
    const result = run('execute','taskflow-db','--json','--command','SELECT COUNT(*) AS n FROM tasks');
    console.log(result);
    assert.equal(JSON.parse(result)[0].results[0].n,0);
  }
  return {start,stop,verifyEmpty,url:path=>new URL(path,base)};
}
