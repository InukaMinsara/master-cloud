import { spawnSync } from 'child_process';

const exe = 'd:\\\\Im Share X\\\\Master Cloud\\\\dist-desktop\\\\win-unpacked\\\\Master Cloud.exe';
console.log('Running synchronously:', exe);

const res = spawnSync(exe, ['--enable-logging'], {
  timeout: 5000,
  encoding: 'utf8'
});

console.log('Status:', res.status);
console.log('Stdout:', res.stdout);
console.log('Stderr:', res.stderr);
console.log('Error:', res.error);
