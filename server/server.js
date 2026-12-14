// Porkour online server for Node (Render, local tests): an HTTP + WebSocket front for the shared logic in hub.js
// (the Cloudflare Worker, worker.js, uses the same hub). Env: PORT (8080), ALLOWED_ORIGINS (comma list, optional),
// RENDER_SERVICE_NAME (shown on the status page) + everything hub.js reads.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import fs from 'node:fs';
import { createHub } from './hub.js';
import { memoryStore } from './friends.js';

const PORT = Number(process.env.PORT || 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
// friends' accounts: DATA_FILE (a JSON file) when set, else memory only (Render's free disk is wiped on every deploy
// anyway: the Cloudflare server is the one that keeps them)
function fileStore(file) {
  const all = new Map();
  try { for (const a of JSON.parse(fs.readFileSync(file, 'utf8'))) all.set(a.uid, a); } catch { /* new */ }
  let t = null;
  return {
    load: () => [...all.values()],
    put(a) { all.set(a.uid, a); t ??= setTimeout(() => { t = null; fs.writeFile(file, JSON.stringify([...all.values()]), () => {}); }, 1000); },
  };
}
const hub = createHub(process.env, process.env.DATA_FILE ? fileStore(process.env.DATA_FILE) : memoryStore());

const server = http.createServer((req, res) => {
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  res.writeHead(200, headers);
  res.end(JSON.stringify(req.url?.startsWith('/rooms') ? hub.publicRooms() : hub.status(process.env.RENDER_SERVICE_NAME || '')));
});

const wss = new WebSocketServer({
  server, maxPayload: 256 * 1024,
  verifyClient: (info) => !ORIGINS.length || ORIGINS.includes(info.origin),
});

wss.on('connection', (ws, req) => {
  ws.out = (d) => ws.send(d, { binary: typeof d !== 'string' });
  ws.isOpen = () => ws.readyState === ws.OPEN;
  ws.backlog = () => ws.bufferedAmount;
  ws.end = (code, reason) => ws.close(code, reason);
  ws.kill = () => ws.terminate();
  ws.alive = true;
  hub.open(ws, req.headers.origin);
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', (data, isBinary) => hub.message(ws, isBinary ? data : data.toString()));
  ws.on('close', (code) => hub.closed(ws, code));
  ws.on('error', () => {});
});

// drop dead connections (closed laptops, lost Wi-Fi)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 15000).unref();

server.listen(PORT, () => console.log(`porkour server on :${PORT} (google sign-in ${hub.GOOGLE_CLIENT_ID ? 'on' : 'off'}, early access ${hub.EARLY_ACCESS ? 'on' : 'off'})`));
