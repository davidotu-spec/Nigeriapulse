import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(dir,x.name)):[path.join(dir,x.name)]);}
const files=walk('dist');
assert.ok(fs.existsSync('dist/index.html'));
assert.ok(fs.existsSync('dist-server/server.cjs'));
assert.ok(!files.some(f=>/server\.(?:c?js|mjs)(?:\.map)?$|\.map$|(?:^|\/)\.env/.test(f)), 'Server code or source map in public artifacts');
for(const file of files.filter(f=>/\.(?:js|html|css)$/.test(f))){
  const content=fs.readFileSync(file,'utf8');
  assert.ok(!/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|GEMINI_API_KEY|ADMIN_SECRET|firebase-admin\/app/.test(content),'Potential private server material in '+file);
}
console.log('Public artifact separation checks passed.');
