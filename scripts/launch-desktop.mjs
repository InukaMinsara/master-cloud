import { spawn } from 'child_process';

const exe = 'C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud\\Master Cloud.exe';
console.log('Spawning detached:', exe);

const child = spawn(exe, [], {
  detached: true,
  stdio: 'ignore'
});

child.unref();
console.log('Master Cloud launched with PID:', child.pid);
process.exit(0);
