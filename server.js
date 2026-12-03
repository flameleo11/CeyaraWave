// 零依赖本地服务：波形编辑器（getUserMedia 需要 localhost 安全上下文）
// 保存的配置写入 tools/wave-editor/output 目录；默认配置放在本工具根目录 default-config.json
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 4322;
const ROOT = __dirname;
const OUT_DIR = path.join(ROOT, 'output');
const DEFAULT_FILE = path.join(ROOT, 'default-config.json');
const AUDIO_DIR = path.join(ROOT, 'audio');
const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function respondJson(res, code, payload) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function serveStatic(res, pathname) {
  let rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const filePath = path.join(ROOT, rel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function listConfigFiles() {
  let files = [];
  try {
    files = fs.readdirSync(OUT_DIR);
  } catch {
    return [];
  }
  return files
    .filter((name) => /^wave-config.*\.json$/i.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(OUT_DIR, name));
      return { file: name, mtime: stat.mtime.toISOString(), size: stat.size };
    })
    .sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
}

function listConfigs(res) {
  respondJson(res, 200, { ok: true, dir: OUT_DIR, files: listConfigFiles() });
}

function readConfigFile(res, file) {
  const name = file ? path.basename(file) : '';
  if (file && (!name || name !== file || !/\.json$/i.test(name))) {
    return respondJson(res, 400, { ok: false, error: '非法文件名' });
  }
  const target = name
    ? path.join(OUT_DIR, name)
    : (() => {
        const list = listConfigFiles();
        return list.length ? path.join(OUT_DIR, list[0].file) : '';
      })();
  if (!target) return respondJson(res, 404, { ok: false, error: 'output 目录还没有保存过配置' });
  fs.readFile(target, 'utf8', (err, data) => {
    if (err) return respondJson(res, 404, { ok: false, error: '配置文件不存在' });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(data);
  });
}

function readDefault(res) {
  fs.readFile(DEFAULT_FILE, 'utf8', (err, data) => {
    if (err) return respondJson(res, 404, { ok: false, error: '默认配置文件缺失' });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(data);
  });
}

function listAudio(res) {
  let files = [];
  try {
    files = fs
      .readdirSync(AUDIO_DIR)
      .filter((name) => AUDIO_EXT.includes(path.extname(name).toLowerCase()))
      .map((name) => ({ file: name, size: fs.statSync(path.join(AUDIO_DIR, name)).size }));
  } catch {
    // 目录不存在时返回空列表
  }
  respondJson(res, 200, { ok: true, dir: AUDIO_DIR, files });
}

function saveConfig(req, res) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 1024 * 1024) req.destroy();
  });
  req.on('end', () => {
    try {
      const data = JSON.parse(body || '{}');
      fs.mkdirSync(OUT_DIR, { recursive: true });
      const name = `wave-config-${timestamp()}.json`;
      const target = path.join(OUT_DIR, name);
      fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf8');
      console.log(`[wave-editor] 配置已保存: ${target}`);
      respondJson(res, 200, { ok: true, file: name, path: target });
    } catch (error) {
      respondJson(res, 400, { ok: false, error: error.message });
    }
  });
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname === '/api/save-wave-config' && req.method === 'POST') {
      saveConfig(req, res);
      return;
    }
    if (url.pathname === '/api/wave-configs' && req.method === 'GET') {
      listConfigs(res);
      return;
    }
    if (url.pathname === '/api/wave-config' && req.method === 'GET') {
      readConfigFile(res, url.searchParams.get('file'));
      return;
    }
    if (url.pathname === '/api/default-config' && req.method === 'GET') {
      readDefault(res);
      return;
    }
    if (url.pathname === '/api/audio-files' && req.method === 'GET') {
      listAudio(res);
      return;
    }
    serveStatic(res, url.pathname);
  })
  .listen(PORT, () => {
    console.log(`波形编辑器已启动: http://localhost:${PORT}`);
    console.log(`输出目录: ${OUT_DIR}`);
    console.log(`默认配置: ${DEFAULT_FILE}`);
  });
