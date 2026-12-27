const fs = require('fs');
const path = require('path');

const source = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist');
const target = path.join(__dirname, 'vendor');
fs.mkdirSync(target, { recursive: true });
fs.copyFileSync(path.join(source, 'sql-wasm.js'), path.join(target, 'sql-wasm.cjs'));
fs.copyFileSync(path.join(source, 'sql-wasm.wasm'), path.join(target, 'sql-wasm.wasm'));
