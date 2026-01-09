const fs = require('fs');
const path = require('path');

let packageRoot = null;

try {
  const pkgJson = require.resolve('h5p-standalone/package.json', { paths: [path.join(__dirname, '..')] });
  packageRoot = path.dirname(pkgJson);
} catch {
  // ignore
}

const srcDir = packageRoot ? path.join(packageRoot, 'dist') : null;
const destDir = path.join(__dirname, '..', 'public', 'h5p-standalone');

if (!srcDir || !fs.existsSync(srcDir)) {
  console.warn('h5p-standalone is not installed yet; skipping asset copy.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });

// Node.js 16+ supports fs.cpSync
fs.cpSync(srcDir, destDir, { recursive: true, force: true });

console.log('h5p-standalone assets copied successfully!');
