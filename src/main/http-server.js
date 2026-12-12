'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_PORT } = require('../shared/protocol');

function getBridgeDir() {
  return path.join(os.homedir(), '.ag-pixel-pet');
}

function getBridgeFilePath() {
  return path.join(getBridgeDir(), 'bridge.json');
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size <= maxBytes) chunks.push(c);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

class LocalHttpServer {
  constructor(options) {
    this.port = options.port || DEFAULT_PORT;
    this.coordinator = options.coordinator;
    this.onControl = options.onControl;
    this.onLsBridge = options.onLsBridge;
    this.getLsConnected = options.getLsConnected;
    this.getSettings = options.getSettings;
    this.token = crypto.randomBytes(18).toString('hex');
    this.server = null;
  }

  writeBridgeFile() {
    const dir = getBridgeDir();
    fs.mkdirSync(dir, { recursive: true });
    const payload = {
      port: this.port,
      token: this.token,
      pid: process.pid,
      updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(getBridgeFilePath(), JSON.stringify(payload, null, 2), 'utf8');
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer(async (req, res) => {
        const send = (code, obj) => {
          const body = JSON.stringify(obj);
          res.writeHead(code, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(body)
          });
          res.end(body);
        };

        const urlPath = (req.url || '/').split('?')[0];

        if (req.method === 'GET' && urlPath === '/health') {
          const snap = this.coordinator.getSnapshot();
          return send(200, {
            ok: true,
            app: 'ag-pixel-pet',
            version: '1.1.0',
            port: this.port,
            pid: process.pid,
            topTasks: snap.topTaskCount,
            subagents: snap.subagentCount,
            lsConnected: this.getLsConnected ? Boolean(this.getLsConnected()) : false
          });
        }

        if (req.method === 'GET' && urlPath === '/state') {
          return send(200, {
            ok: true,
            snapshot: this.coordinator.getSnapshot(),
            settings: this.getSettings ? this.getSettings() : {}
          });
        }

        if (req.method === 'POST' && urlPath === '/event') {
          const auth = req.headers['x-ag-pet-token'];
          if (auth && auth !== this.token) {
            return send(401, { ok: false, error: 'invalid_token' });
          }
          const body = await readJsonBody(req);
          if (body && body._lsBridge) {
            if (this.onLsBridge) this.onLsBridge(body._lsBridge);
            delete body._lsBridge;
          }
          this.coordinator.handleEvent(body);
          return send(200, { ok: true });
        }

        if (req.method === 'POST' && urlPath === '/control') {
          const body = await readJsonBody(req);
          if (this.onControl) {
            const result = await this.onControl(body);
            return send(200, { ok: true, result });
          }
          return send(200, { ok: true });
        }

        send(404, { ok: false, error: 'not_found' });
      });

      this.server.on('error', reject);
      this.server.listen(this.port, '127.0.0.1', () => {
        try { this.writeBridgeFile(); } catch {}
        resolve();
      });
    });
  }

  stop() {
    if (this.server) {
      try { this.server.close(); } catch {}
      this.server = null;
    }
  }
}

module.exports = { LocalHttpServer, getBridgeDir, getBridgeFilePath };
