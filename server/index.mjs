import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JsonStore } from './store.mjs';
import { HttpError, authenticate, register, createTitle, vote, comment, react, rate } from './domain.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4300);
const github = process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY ? { repository: process.env.GITHUB_REPOSITORY, branch: process.env.GITHUB_BRANCH || 'main', token: process.env.GITHUB_TOKEN } : null;
let secret = process.env.IDENTITY_SECRET;
if (github && (!secret || secret.length < 32)) throw new Error('Configure IDENTITY_SECRET persistente com pelo menos 32 caracteres.');
if (!secret) {
  const file = path.join(root, '.local/identity-secret');
  await mkdir(path.dirname(file), { recursive: true });
  try { secret = await readFile(file, 'utf8'); } catch { secret = randomBytes(48).toString('base64url'); await writeFile(file, secret, { mode: 0o600 }); }
}
const store = new JsonStore(process.env.DATA_FILE || path.join(root, 'public/data/community.json'), github);
const originals = JSON.parse(await readFile(path.join(root, 'public/data/catalog.json'), 'utf8')).animes;
const allowed = (process.env.ALLOWED_ORIGINS || 'http://127.0.0.1:4200,http://localhost:4200,http://127.0.0.1:4300,http://localhost:4300').split(',');
const limits = new Map();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => {
  const send = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(data)); };
  try {
    const route = new URL(req.url, 'http://local').pathname;
    const origin = req.headers.origin;
    if (route.startsWith('/api/')) {
      if (origin && !allowed.includes(origin)) return send(403, { message: 'Origem não permitida.' });
      if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      if (route === '/api/state' && req.method === 'GET') {
        const { data } = await store.read();
        return send(200, { ...data, storage: github ? 'github' : 'json', writable: true });
      }
      if (route === '/api/me' && req.method === 'GET') return send(200, authenticate(req.headers.authorization?.replace(/^Bearer /, ''), (await store.read()).data, secret));
      if (req.method !== 'POST') return send(405, { message: 'Edição e exclusão não são permitidas.' });
      if (!['/api/people', '/api/titles', '/api/votes', '/api/comments', '/api/reactions', '/api/ratings'].includes(route)) return send(404, { message: 'Ação não encontrada.' });
      if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { message: 'Envie JSON.' });
      const key = req.socket.remoteAddress;
      const now = Date.now();
      for (const [ip, rate] of limits) if (now - rate.start > 60000) limits.delete(ip);
      const requestRate = limits.get(key) || { start: now, count: 0 }; requestRate.count++; limits.set(key, requestRate);
      if (requestRate.count > 90) return send(429, { message: 'Muitas ações. Aguarde um minuto.' });
      let body = ''; for await (const chunk of req) { body += chunk; if (Buffer.byteLength(body) > 40000) throw new HttpError(413, 'Cadastro muito grande.'); }
      let input; try { input = JSON.parse(body); } catch { throw new HttpError(400, 'JSON inválido.'); }
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Cadastro inválido.');
      const result = await store.mutate(data => {
        if (route === '/api/people') return register(data, input, secret);
        const person = authenticate(req.headers.authorization?.replace(/^Bearer /, ''), data, secret);
        if (route === '/api/titles') return createTitle(data, input, person, originals);
        if (route === '/api/votes') return vote(data, input, person, originals);
        if (route === '/api/reactions') return react(data, input, person, originals);
        if (route === '/api/ratings') return rate(data, input, person, originals);
        return comment(data, input, person, originals);
      });
      return send(201, result);
    }
    if (!['GET', 'HEAD'].includes(req.method)) return send(405, { message: 'Método não permitido.' });
    const dist = path.join(root, 'dist/aniwiki/browser');
    const requested = path.resolve(dist, '.' + decodeURIComponent(route));
    if (!requested.startsWith(dist + path.sep) && requested !== dist) return send(403, { message: 'Caminho inválido.' });
    let file = requested; let content;
    try { content = await readFile(file); } catch { if (path.extname(route)) return send(404, { message: 'Arquivo não encontrado.' }); file = path.join(dist, 'index.html'); content = await readFile(file); }
    res.writeHead(200, { 'Content-Type': (mime[path.extname(file)] || 'application/octet-stream') + (['.html', '.js', '.css', '.json'].includes(path.extname(file)) ? '; charset=utf-8' : ''), 'X-Content-Type-Options': 'nosniff' }); res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) { send(error.status || 500, { message: error.status ? error.message : 'Não foi possível confirmar a gravação. Tente novamente.' }); if (!error.status) console.error(error.message); }
});
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`AniWiki: http://127.0.0.1:${port} — dados em ${github ? 'GitHub JSON' : 'JSON no disco'}`));
