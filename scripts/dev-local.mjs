import { spawn } from 'node:child_process';

const children = [];

function run(command, args) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: false
  });

  children.push(child);

  child.on('exit', (code) => {
    if (code && code !== 0) {
      process.exitCode = code;
      shutdown();
    }
  });
}

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', shutdown);

run('node', ['server.mjs']);
run('npx', ['vite']);
