import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

// Separate temporary persistence directory. Never use --remote.
export function localWrangler(dir) {
  const bin = './node_modules/.bin/wrangler';
  const persistence = ['--local', '--persist-to', dir];
  const run = (...args) =>
    execFileSync(bin, ['d1', ...args, ...persistence], { encoding: 'utf8' });
  let server, base;
  async function start(init) {
    if (init) console.log(run('migrations', 'apply', 'taskflow-db'));
    const probe = createServer();
    probe.listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const port = String(probe.address().port);
    await new Promise((resolve) => probe.close(resolve));
    base = 'http://127.0.0.1:' + port;
    server = spawn(
      bin,
      ['dev', '--ip', '127.0.0.1', '--port', port, ...persistence],
      { stdio: ['ignore', 'inherit', 'inherit'], detached: true },
    );
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error('Wrangler завершив роботу');
      const res = await fetch(base + '/api/health', {
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (res?.ok && (await res.json()).database === 'connected') return;
      await delay(250);
    }
    throw Error('Локальний Worker не відповідає');
  }
  async function stop() {
    if (!server) return;
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      process.kill(-server.pid, 'SIGTERM');
      await exited;
    }
    server = undefined;
  }
  function sql(query) {
    return JSON.parse(
      run('execute', 'taskflow-db', '--json', '--command', query),
    )[0].results;
  }
  return { start, stop, sql, url: (path) => new URL(path, base) };
}
