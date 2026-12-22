'use strict';

/**
 * 个人工作台服务 —— Node 原生 http，零第三方依赖。
 * 运行：node server.js   默认端口 3000，可用 PORT 环境变量覆盖。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Store, COLLECTIONS } = require('./lib/store');
const { ReminderEngine } = require('./lib/reminder');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, 'data', 'db.json');

const store = new Store(DATA_FILE);
const engine = new ReminderEngine(store);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > 2 * 1024 * 1024) { // 2MB 上限
        reject(new Error('请求体过大'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (_) { reject(new Error('JSON 解析失败')); }
    });
    req.on('error', reject);
  });
}

// 静态文件服务，带目录穿越防护
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[\/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC)) return send(res, 403, { error: '禁止访问' });
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') return send(res, 404, { error: '未找到: ' + rel });
      return send(res, 500, { error: '读取失败' });
    }
    send(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
  });
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const seg = parts.slice(1);
  const method = req.method;

  // GET /api/health
  if (seg[0] === 'health' && method === 'GET') {
    return send(res, 200, { ok: true, time: new Date().toISOString(), items: Object.fromEntries(COLLECTIONS.map(c => [c, store.all(c).length])) });
  }

  // GET /api/state —— 全量快照
  if (seg[0] === 'state' && method === 'GET') {
    return send(res, 200, { data: store.snapshot(), logs: engine.logs });
  }

  // POST /api/reminder/check —— 手动触发检查
  if (seg[0] === 'reminder' && seg[1] === 'check' && method === 'POST') {
    const results = await engine.checkOnce();
    return send(res, 200, { ok: true, results });
  }

  // GET /api/logs
  if (seg[0] === 'logs' && method === 'GET') {
    return send(res, 200, { logs: engine.logs });
  }

  // settings: GET/PUT /api/settings
  if (seg[0] === 'settings') {
    if (method === 'GET') return send(res, 200, store.settings());
    if (method === 'PUT') {
      const body = await readBody(req);
      return send(res, 200, store.settings(body));
    }
  }

  // 集合 CRUD: /api/:collection[/:id]
  const collection = seg[0];
  if (COLLECTIONS.includes(collection)) {
    const id = seg[1];
    if (method === 'GET' && !id) return send(res, 200, store.all(collection));
    if (method === 'POST' && !id) {
      const body = await readBody(req);
      const rec = store.add(collection, body);
      return send(res, 201, rec);
    }
    if (method === 'PUT' && id) {
      const body = await readBody(req);
      const rec = store.update(collection, id, body);
      if (!rec) return send(res, 404, { error: '记录不存在' });
      return send(res, 200, rec);
    }
    if ((method === 'DELETE' || method === 'PATCH') && id) {
      if (method === 'PATCH') {
        const body = await readBody(req);
        const rec = store.update(collection, id, body);
        if (!rec) return send(res, 404, { error: '记录不存在' });
        return send(res, 200, rec);
      }
      const ok = store.remove(collection, id);
      if (!ok) return send(res, 404, { error: '记录不存在' });
      return send(res, 200, { ok: true });
    }
  }

  return send(res, 404, { error: '未知 API: ' + url.pathname });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    console.error('[server] 错误:', err);
    if (!res.headersSent) send(res, 400, { error: err.message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`个人工作台已启动: http://localhost:${PORT}`);
  engine.start();
});

// 优雅退出
function shutdown() {
  engine.stop();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

module.exports = { server, store, engine };
