import { spawn } from 'node:child_process';
import { once } from 'node:events';
import electron from 'electron';

const args = process.argv.slice(2);
const development = args[0] === '--dev';
if (development) args.shift();

// Some parent shells run Electron as Node. This process launches the desktop binary.
delete process.env.ELECTRON_RUN_AS_NODE;
let server;
try {
  if (development) {
    const { createServer } = await import('vite');
    server = await createServer();
    await server.listen();
    server.printUrls();
  }

  const child = spawn(electron, ['.', ...args], {
    env: { ...process.env, SPEKTR_DEV: development ? '1' : '0' },
    stdio: 'inherit',
  });
  const stopChild = () => child.kill();
  process.once('exit', stopChild);
  process.once('SIGINT', stopChild);
  process.once('SIGTERM', stopChild);
  try {
    const [code] = await once(child, 'exit');
    process.exitCode = code ?? 1;
  } finally {
    process.off('exit', stopChild);
    process.off('SIGINT', stopChild);
    process.off('SIGTERM', stopChild);
  }
} finally {
  await server?.close();
}
