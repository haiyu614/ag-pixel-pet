'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const EventEmitter = require('events');

class WinSensorBridge extends EventEmitter {
  constructor(exePath) {
    super();
    this.exePath = exePath || path.resolve(__dirname, '../../native/WinSensor.exe');
    this.proc = null;
    this.stopped = false;
    this.buffer = '';
    this.state = {
      altHeld: false,
      lmbDown: undefined,
      fgAntigravity: false,
      typingActive: false,
      typingRate: 0,
      fullscreen: false
    };
  }

  start(typingEnabled = true) {
    if (process.platform !== 'win32') return false;
    if (!fs.existsSync(this.exePath)) return false;
    if (this.proc) return true;
    this.stopped = false;

    const args = typingEnabled ? [] : ['--no-typing'];
    this.proc = spawn(this.exePath, args, {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true
    });

    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      let idx;
      while ((idx = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        try {
          const parsed = JSON.parse(line);
          this.state = {
            altHeld: Boolean(parsed.altHeld),
            lmbDown: typeof parsed.lmbDown === 'boolean' ? parsed.lmbDown : undefined,
            fgAntigravity: Boolean(parsed.fgAntigravity),
            typingActive: Boolean(parsed.typingActive),
            typingRate: Number(parsed.typingRate) || 0,
            fullscreen: Boolean(parsed.fullscreen)
          };
          this.emit('telemetry', this.state);
        } catch {
          // ignore malformed line
        }
      }
    });

    this.proc.on('exit', () => {
      this.proc = null;
      if (!this.stopped) {
        setTimeout(() => {
          if (!this.stopped) this.start(typingEnabled);
        }, 2000);
      }
    });

    this.proc.on('error', () => {
      this.proc = null;
    });

    return true;
  }

  sendCommand(cmd) {
    if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed) return;
    try {
      this.proc.stdin.write(`${cmd}\n`);
    } catch {
      // ignore
    }
  }

  setTypingEnabled(enabled) {
    this.sendCommand(enabled ? 'typing:on' : 'typing:off');
  }

  focusAntigravity() {
    this.sendCommand('focus_antigravity');
  }

  stop() {
    this.stopped = true;
    if (this.proc) {
      this.sendCommand('quit');
      const p = this.proc;
      this.proc = null;
      setTimeout(() => {
        try { if (!p.killed) p.kill(); } catch {}
      }, 300);
    }
  }
}

module.exports = { WinSensorBridge };
