'use strict';

const http = require('http');

/**
 * Lightweight Connect HTTP+JSON client for Antigravity's local ConversationService.
 * Uses strictly in-memory credentials bridged from Antigravity hook env vars
 * (ANTIGRAVITY_LS_ADDRESS, ANTIGRAVITY_CSRF_TOKEN, optional ANTIGRAVITY_PROJECT_ID).
 */
function parseHostPort(address) {
  const clean = String(address || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const idx = clean.lastIndexOf(':');
  if (idx <= 0) return null;
  const host = clean.slice(0, idx);
  const port = Number(clean.slice(idx + 1));
  if (!host || !Number.isFinite(port) || port <= 0) return null;
  return { host, port };
}

function createConversation(lsConfig, options = {}) {
  return new Promise((resolve) => {
    if (!lsConfig || !lsConfig.address || !lsConfig.csrfToken) {
      return resolve({
        ok: false,
        reason: 'not_connected',
        error: '尚未绑定 Antigravity 本地服务（请先在 Antigravity 中触发任意对话即可自动连接）'
      });
    }

    const hp = parseHostPort(lsConfig.address);
    if (!hp) {
      return resolve({ ok: false, reason: 'invalid_address', error: '本地服务地址格式无效' });
    }

    const promptText = String(options.prompt || '').trim();
    if (!promptText) {
      return resolve({ ok: false, reason: 'empty_prompt', error: '请输入任务内容' });
    }

    const payload = {
      model: String(options.model || 'flash'),
      tags: ['ag-pixel-pet'],
      prompt: [{ text: promptText }]
    };
    if (options.title && String(options.title).trim()) {
      payload.title = String(options.title).trim().slice(0, 60);
    }
    const proj = options.projectId || lsConfig.projectId;
    if (proj && String(proj).trim()) {
      payload.projectId = String(proj).trim();
    }

    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: hp.host,
        port: hp.port,
        path: '/product.v1.ConversationService/CreateConversation',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': lsConfig.csrfToken,
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: Number(options.timeoutMs) || 5000
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          let parsed = {};
          try { parsed = raw ? JSON.parse(raw) : {}; } catch {}
          if (res.statusCode >= 200 && res.statusCode < 300) {
            const conv = parsed.conversation || {};
            resolve({
              ok: true,
              conversationId: conv.id || '',
              title: (conv.annotations && conv.annotations.title) || (conv.state && conv.state.summary) || ''
            });
          } else {
            resolve({
              ok: false,
              reason: `http_${res.statusCode}`,
              error: parsed.message || `创建对话失败 (HTTP ${res.statusCode})`
            });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, reason: 'timeout', error: '连接 Antigravity 超时，请确认 IDE 正在运行' });
    });
    req.on('error', (err) => {
      resolve({ ok: false, reason: 'network_error', error: `无法连接 Antigravity：${err.message}` });
    });

    req.write(body);
    req.end();
  });
}

module.exports = { createConversation, parseHostPort };
