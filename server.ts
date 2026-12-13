import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve dist directory safely whether run via `tsx server.ts` or `node dist/server.mjs`
const DIST_DIR = fs.existsSync(path.resolve(__dirname, 'index.html'))
  ? __dirname
  : path.resolve(__dirname, 'dist');

const rawPort = Number(process.env.PORT ?? 3000);
const PORT = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3000;
const HOST = process.env.HOST && process.env.HOST.trim().length > 0 ? process.env.HOST.trim() : '127.0.0.1';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', false);

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Content-Security-Policy', CSP_DIRECTIVES);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  next();
});

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.use(
  express.static(DIST_DIR, {
    index: 'index.html',
    dotfiles: 'deny',
    etag: true,
    maxAge: '1h',
  }),
);

app.use((_req: Request, res: Response) => {
  const indexFile = path.resolve(DIST_DIR, 'index.html');
  if (!indexFile.startsWith(DIST_DIR + path.sep) || !fs.existsSync(indexFile)) {
    res.status(404).send('Not Found');
    return;
  }
  res.sendFile(indexFile);
});

app.listen(PORT, HOST, () => {
  console.log(`Harborview Clinical production server listening on http://${HOST}:${PORT}`);
});
