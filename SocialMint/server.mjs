import { createServer, request } from 'node:http';
import { readFileSync } from 'node:fs';

const port = Number(process.env.SOCIALMINT_PORT || 8780);
const workerPort = Number(process.env.SOCIALMINT_WORKER_PORT || 8765);
const workerHost = `127.0.0.1:${workerPort}`;
const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
const assets = new Map([
  ['/dashboard', ['index.html', 'text/html']],
  ['/dashboard/style.css', ['style.css', 'text/css']],
  ['/dashboard/app.js', ['app.js', 'text/javascript']],
]);
const actions = new Set(['job', 'tiktok', 'start', 'download', 'import/link', 'import/file', 'import/youtube']);

function send(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function proxy(incoming, response, pathname, sessionOnly = false) {
  const headers = { Host: workerHost };
  for (const key of ['cookie', 'content-type', 'content-length', 'x-socialmint-video']) {
    if (incoming.headers[key]) headers[key] = incoming.headers[key];
  }
  if (incoming.method === 'POST') headers.Origin = `http://${workerHost}`;
  const upstream = request({
    hostname: '127.0.0.1', port: workerPort, path: pathname, method: incoming.method, headers,
    timeout: pathname.endsWith('/import/file') ? 180_000 : 30_000,
  }, reply => {
    if (reply.headers['set-cookie']) response.setHeader('Set-Cookie', reply.headers['set-cookie']);
    if (sessionOnly) {
      reply.resume();
      response.writeHead(reply.statusCode === 200 ? 204 : 503);
      response.end();
      return;
    }
    response.writeHead(reply.statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    reply.on('error', () => response.destroy());
    reply.pipe(response);
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => {
    if (response.headersSent) return response.destroy();
    send(response, 503, { error: 'Local video worker is offline.' });
  });
  response.on('close', () => {
    if (!response.writableFinished) upstream.destroy();
  });
  incoming.pipe(upstream);
}

createServer((incoming, response) => {
  const { method, url, headers } = incoming;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://www.youtube.com");
  if (!allowedHosts.has(headers.host) || (method === 'POST' && headers.origin !== `http://${headers.host}`)) {
    return send(response, 403, { error: 'Open SocialMint on this PC.' });
  }
  const pathname = url.split('?')[0];
  if (pathname === '/' && method === 'GET') {
    response.writeHead(302, { Location: '/dashboard' });
    return response.end();
  }
  if (method === 'GET' && assets.has(pathname)) {
    const [file, type] = assets.get(pathname);
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    return response.end(readFileSync(new URL(`./studio/${file}`, import.meta.url)));
  }
  if (method === 'GET' && pathname === '/dashboard/api/session') {
    return proxy(incoming, response, '/dashboard', true);
  }
  if ((method === 'GET' && pathname === '/dashboard/api/overview') ||
      (method === 'POST' && pathname.startsWith('/dashboard/api/') && actions.has(pathname.slice(15)))) {
    return proxy(incoming, response, pathname);
  }
  send(response, 404, { error: 'Page not found.' });
}).listen(port, '127.0.0.1', () => console.log(`SocialMint Studio · http://127.0.0.1:${port}/dashboard`));
