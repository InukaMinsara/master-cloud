import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';

const exe = 'C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud\\Master Cloud.exe';
const script = 'C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud\\resources\\app.asar.unpacked\\scripts\\master-ram-engine.mjs';

console.log('Testing launch of master-ram-engine using Master Cloud.exe with ELECTRON_RUN_AS_NODE=1');

const child = spawn(exe, [script], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});

child.stdout.on('data', (d) => console.log('STDOUT:', d.toString()));
child.stderr.on('data', (d) => console.log('STDERR:', d.toString()));

child.on('exit', (code, sig) => {
  console.log('Exited with code:', code, 'signal:', sig);
});

setTimeout(() => {
  console.log('Timeout reached. Checking if process is still alive...');
  try {
    process.kill(child.pid, 0);
    console.log('Child is still alive! PID:', child.pid);
  } catch (e) {
    console.log('Child exited.');
  }
  process.exit(0);
}, 3000);
