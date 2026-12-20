// Adapt patched upstream glob's CommonJS exports for legacy Jest and codegen.
// ESM exports and matching implementation remain upstream.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'node_modules');
const marker = '// AGRITWIN legacy glob compatibility';
const visited = new Set();
function scanModules(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '.bin') continue;
    const location = path.join(dir, entry.name);
    if (entry.name.startsWith('@')) {
      for (const child of fs.readdirSync(location, { withFileTypes: true }))
        if (child.isDirectory()) inspect(path.join(location, child.name));
    } else inspect(location);
  }
}
function inspect(location) {
  if (visited.has(location)) return;
  visited.add(location);
  const manifest = path.join(location, 'package.json');
  if (fs.existsSync(manifest)) {
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (pkg.name === 'glob' && pkg.version === '14.0.6') {
      for (const entry of ['index.js', 'index.min.js']) {
        const file = path.join(location, 'dist/commonjs', entry);
        if (!fs.existsSync(file))
          throw new Error('Unexpected glob package layout');
        const source = fs.readFileSync(file, 'utf8');
        if (!source.includes(marker))
          fs.appendFileSync(
            file,
            `
${marker}
const upstreamGlob = module.exports;
function legacyGlob(pattern, options, callback) {
  if (typeof options === 'function') { callback = options; options = {}; }
  const result = upstreamGlob.glob(pattern, options || {});
  if (typeof callback === 'function') result.then(files => callback(null, files), callback);
  return result;
}
module.exports = Object.assign(legacyGlob, upstreamGlob, { glob: legacyGlob, sync: upstreamGlob.globSync });
const promiseGlob = (...args) => upstreamGlob.glob(...args);
promiseGlob.sync = upstreamGlob.globSync;
legacyGlob[require('node:util').promisify.custom] = promiseGlob;
`,
          );
      }
    }
  }
  scanModules(path.join(location, 'node_modules'));
}
scanModules(root);
