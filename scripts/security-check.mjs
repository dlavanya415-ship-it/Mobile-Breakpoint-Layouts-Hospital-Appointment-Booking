import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SECRET_VAR_PATTERN = /^VITE_.*(SECRET|TOKEN|KEY|PASSWORD|PASSCODE|CREDENTIAL|AUTH|PRIVATE)/i;
const SECRET_VALUE_PATTERNS = [
  { name: 'Google API key', regex: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: 'OpenAI/Stripe secret key', regex: /\bsk-(?:live|test|proj)?[0-9A-Za-z_-]{16,}/ },
  { name: 'GitHub PAT', regex: /\bgh[pousr]_[0-9A-Za-z]{20,}/ },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'PEM private key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const UNSAFE_CODE_PATTERNS = [
  { name: 'dangerouslySetInnerHTML', regex: /dangerouslySetInnerHTML/ },
  { name: 'innerHTML assignment', regex: /\.innerHTML\s*=/ },
  { name: 'outerHTML assignment', regex: /\.outerHTML\s*=/ },
  { name: 'document.write', regex: /\bdocument\.write\s*\(/ },
  { name: 'eval call', regex: /\beval\s*\(/ },
  { name: 'new Function', regex: /\bnew\s+Function\s*\(/ },
];

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.html', '.css']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage']);

function collectFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath));
    } else if (SCAN_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

const failures = [];

// 1. Check .env.example and active process.env for secret-like VITE_* variables
const envExamplePath = path.join(ROOT, '.env.example');
if (fs.existsSync(envExamplePath)) {
  const envContent = fs.readFileSync(envExamplePath, 'utf8');
  for (const [idx, rawLine] of envContent.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex > 0) {
      const key = line.slice(0, eqIndex).trim();
      if (SECRET_VAR_PATTERN.test(key)) {
        failures.push(`.env.example:${idx + 1} disallows secret-like client variable "${key}"`);
      }
    }
  }
}

for (const key of Object.keys(process.env)) {
  if (SECRET_VAR_PATTERN.test(key)) {
    failures.push(`process.env disallows secret-like client variable "${key}"`);
  }
}

// 2. Scan source files (excluding scripts/security-*.mjs and tests/)
const filesToScan = [
  ...collectFiles(path.join(ROOT, 'src')),
  path.join(ROOT, 'index.html'),
  path.join(ROOT, 'vite.config.ts'),
  path.join(ROOT, 'server.ts'),
].filter((p) => fs.existsSync(p));

for (const filePath of filesToScan) {
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');

  for (const pattern of SECRET_VALUE_PATTERNS) {
    if (pattern.regex.test(content)) {
      failures.push(`${rel}: detected potential ${pattern.name}`);
    }
  }

  for (const pattern of UNSAFE_CODE_PATTERNS) {
    if (pattern.regex.test(content)) {
      failures.push(`${rel}: detected disallowed unsafe sink (${pattern.name})`);
    }
  }

  const viteRefMatches = content.match(/\bVITE_[A-Z0-9_]+\b/g) || [];
  for (const ref of viteRefMatches) {
    if (SECRET_VAR_PATTERN.test(ref)) {
      failures.push(`${rel}: disallowed secret-like VITE_ reference "${ref}"`);
    }
  }
}

if (failures.length > 0) {
  console.error('Security pre-flight check failed:');
  for (const msg of failures) {
    console.error(` - ${msg}`);
  }
  process.exit(1);
}

console.log(`Security pre-flight passed (${filesToScan.length} files scanned, 0 issues).`);
