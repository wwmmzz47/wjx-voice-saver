import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
for (const name of ['manifest.json', 'README.md', 'background.js', 'src/content/dock.js']) {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) continue;
  const buf = fs.readFileSync(file);
  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  let text = buf.toString('utf8');
  if (hasBom) {
    text = text.slice(1);
    fs.writeFileSync(file, text, 'utf8');
  }
  console.log(name.padEnd(22), 'bom=' + hasBom, hasBom ? '-> 已去掉' : '');
}

const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
console.log('\nmanifest 解析成功：version =', manifest.version, ', options_ui =', manifest.options_ui && manifest.options_ui.page);
