import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PORT = 47921;
const TASK_NAME = 'AgPixelPetLauncher';

function readStdin(timeoutMs = 150) {
  return new Promise((resolve) => {
    let data = '';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { process.stdin.pause(); } catch {}
      resolve(data);
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

function readBridgeInfo() {
  try {
    const p = path.join(os.homedir(), '.ag-pixel-pet', 'bridge.json');
    if (!fs.existsSync(p)) return { port: DEFAULT_PORT, token: '' };
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    return {
      port: Number(j.port) || DEFAULT_PORT,
      token: typeof j.token === 'string' ? j.token : ''
    };
  } catch {
    return { port: DEFAULT_PORT, token: '' };
  }
}

function isAutoLaunchEnabled() {
  try {
    const p = path.join(os.homedir(), '.ag-pixel-pet', 'settings.json');
    if (!fs.existsSync(p)) return true;
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    return j?.settings?.autoLaunch !== false;
  } catch {
    return true;
  }
}

function readAppPaths() {
  try {
    const p = path.join(PLUGIN_ROOT, 'app-path.json');
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function postEvent(port, token, payload, timeoutMs = 180) {
  return new Promise((resolve) => {
    const body = JSON.stringify(payload);
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body)
    };
    if (token) headers['x-ag-pet-token'] = token;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/event',
        method: 'POST',
        headers,
        timeout: timeoutMs
      },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.write(body);
    req.end();
  });
}

function launchPetDetached() {
  return new Promise((resolve) => {
    const appPaths = readAppPaths();
    const spawnFallback = () => {
      try {
        if (appPaths && appPaths.electronExe && appPaths.appDir && fs.existsSync(appPaths.electronExe)) {
          const child = spawn(appPaths.electronExe, [appPaths.appDir], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          });
          child.on('error', () => {});
          child.unref();
        }
      } catch {}
      resolve();
    };

    if (process.platform === 'win32') {
      execFile('schtasks', ['/Run', '/TN', TASK_NAME], { timeout: 450, windowsHide: true }, (err) => {
        if (err) spawnFallback();
        else resolve();
      });
    } else {
      spawnFallback();
    }
  });
}

async function main() {
  let payload = {};
  try {
    const raw = await readStdin();
    if (raw && raw.trim()) payload = JSON.parse(raw);
  } catch {
    payload = {};
  }

  const evt = String(payload.hookEventName || '');
  const { port, token } = readBridgeInfo();

  // Extract subagent conversationId from PostToolUse response text if present
  if (evt === 'PostToolUse' && payload.toolCall && payload.toolCall.name === 'invoke_subagent') {
    const out = JSON.stringify(payload.toolResponse || payload.toolResult || payload.output || '');
    const m = out.match(/conversationId["':\s]+([a-zA-Z0-9-]+)/i);
    if (m) payload.subagentConversationId = m[1];
  }

  // Forward local Antigravity LS connection info strictly in memory over 127.0.0.1 for C2 Quick Dispatch
  if (process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    payload._lsBridge = {
      address: process.env.ANTIGRAVITY_LS_ADDRESS,
      csrfToken: process.env.ANTIGRAVITY_CSRF_TOKEN,
      projectId: process.env.ANTIGRAVITY_PROJECT_ID || ''
    };
  }

  const ok = await postEvent(port, token, payload);
  if (!ok && (evt === 'SessionStart' || evt === 'PreInvocation') && isAutoLaunchEnabled()) {
    await launchPetDetached();
  }

  // Always emit fast non-blocking response to Antigravity
  if (evt === 'PreToolUse') {
    process.stdout.write('{"decision":"allow"}\n');
  } else {
    process.stdout.write('{}\n');
  }
}

main().catch(() => {
  process.stdout.write('{}\n');
});
