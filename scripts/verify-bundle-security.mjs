import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.join(process.cwd(), 'dist');

const FORBIDDEN_PATTERNS = [
  { name: 'Google API key', regex: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: 'OpenAI/Stripe secret key', regex: /\bsk-(?:live|test|proj)?[0-9A-Za-z_-]{16,}/ },
  { name: 'GitHub PAT', regex: /\bgh[pousr]_[0-9A-Za-z]{20,}/ },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'PEM private key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Secret-like VITE_ identifier', regex: /\bVITE_[A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD|PASSCODE|CREDENTIAL|PRIVATE)[A-Z0-9_]*\b/ },
];

function collectBundleFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectBundleFiles(full));
    } else if (/\.(js|mjs|css|html)$/i.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('Bundle verification failed: dist/ directory does not exist.');
  process.exit(1);
}

const bundleFiles = collectBundleFiles(DIST_DIR);
const failures = [];

for (const file of bundleFiles) {
  const rel = path.relative(process.cwd(), file);
  const content = fs.readFileSync(file, 'utf8');
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(content)) {
      failures.push(`${rel}: matched forbidden bundle pattern (${rule.name})`);
    }
  }
}

if (failures.length > 0) {
  console.error('Post-build bundle security check failed:');
  for (const f of failures) {
    console.error(` - ${f}`);
  }
  process.exit(1);
}

console.log(`Bundle security verification passed (${bundleFiles.length} output files verified).`);
