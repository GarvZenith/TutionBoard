const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

let worker = null;
let buffer = '';
let nextId = 1;
const pending = new Map();

function getWorkerExePath() {
  return path.join(__dirname, 'InkWorker.exe');
}

function ensureWorker() {
  if (process.platform !== 'win32') return null;
  if (worker && !worker.killed) return worker;

  const exePath = getWorkerExePath();
  if (!fs.existsSync(exePath)) return null;

  worker = spawn(exePath, [], {
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  });

  worker.stdout.setEncoding('utf8');
  worker.stdout.on('data', (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        const resolver = pending.get(msg.id);
        if (resolver) {
          pending.delete(msg.id);
          resolver(msg.text || '');
        }
      } catch {
        // ignore malformed line
      }
    }
  });

  worker.on('exit', () => {
    worker = null;
    for (const resolve of pending.values()) {
      resolve('');
    }
    pending.clear();
  });

  return worker;
}

function recognizeStrokesWindows(strokes, lang = 'en-US', aspect = 1.6) {
  return new Promise((resolve) => {
    const proc = ensureWorker();
    if (!proc || !Array.isArray(strokes) || strokes.length === 0) {
      return resolve('');
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        resolve('');
      }
    }, 3000);

    pending.set(id, (text) => {
      clearTimeout(timer);
      resolve(text || '');
    });

    try {
      proc.stdin.write(JSON.stringify({ id, lang, aspect, strokes }) + '\n');
    } catch {
      clearTimeout(timer);
      pending.delete(id);
      resolve('');
    }
  });
}

function shutdownInkWorker() {
  if (worker && !worker.killed) {
    try {
      worker.kill();
    } catch {
      // ignore
    }
    worker = null;
  }
}

module.exports = {
  recognizeStrokesWindows,
  shutdownInkWorker,
};
