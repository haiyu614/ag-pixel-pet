import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const SRC_PLUGIN = path.join(APP_DIR, 'plugin');
const DEST_PLUGIN = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ag-pixel-pet');
const ELECTRON_EXE = path.join(APP_DIR, 'node_modules', 'electron', 'dist', 'electron.exe');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

copyDir(SRC_PLUGIN, DEST_PLUGIN);

const appPathInfo = {
  appDir: APP_DIR,
  electronExe: ELECTRON_EXE,
  installedAt: new Date().toISOString()
};
fs.writeFileSync(path.join(DEST_PLUGIN, 'app-path.json'), JSON.stringify(appPathInfo, null, 2), 'utf8');

console.log(`Installed Antigravity plugin to: ${DEST_PLUGIN}`);

// Register interactive Windows Scheduled Task so hooks can launch the GUI onto the real user desktop
if (process.platform === 'win32' && fs.existsSync(ELECTRON_EXE)) {
  try {
    const tr = `"${ELECTRON_EXE}" "${APP_DIR}"`;
    execFileSync(
      'schtasks',
      ['/Create', '/TN', 'AgPixelPetLauncher', '/TR', tr, '/SC', 'ONCE', '/ST', '00:00', '/F'],
      { stdio: 'pipe', windowsHide: true }
    );
    console.log('Registered Windows interactive launcher task: AgPixelPetLauncher');
  } catch (err) {
    console.warn('Note: Could not register AgPixelPetLauncher scheduled task (direct spawn fallback remains active):', err.message);
  }
}
