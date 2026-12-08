import { execSync } from 'child_process';
import http from 'http';

console.log('=== CHECKING MASTER CLOUD & SYSTEM STATUS ===');

try {
  const tasklist = execSync('tasklist /v /fi "IMAGENAME eq Master Cloud.exe" /fo csv').toString();
  console.log('Tasklist for Master Cloud:\n', tasklist);
} catch (e) {
  console.log('Tasklist error:', e.message);
}

// Check port 9060
const checkHttp = (port, name) => {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/health`, { timeout: 1500 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ port, name, status: res.statusCode, data }));
    });
    req.on('error', (err) => resolve({ port, name, status: 'ERROR', error: err.message }));
    req.on('timeout', () => { req.destroy(); resolve({ port, name, status: 'TIMEOUT' }); });
  });
};

const r9060 = await checkHttp(9060, 'Master RAM Engine');
const r5173 = await checkHttp(5173, 'Vite Dev / Web');

console.log('Port 9060 (Master RAM):', r9060);
console.log('Port 5173 (Vite/Web):', r5173);
