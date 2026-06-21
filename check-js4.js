const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const htmlPath = path.join(__dirname, 'server/public/admin/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const scriptRegex = /<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;
const m = scriptRegex.exec(html);
const jsPath = '/tmp/admin_script.js';
fs.writeFileSync(jsPath, m[1]);
console.log('脚本已写入:', jsPath, '长度:', m[1].length);

try {
  execSync(`node --check ${jsPath}`, { stdio: 'pipe' });
  console.log('✅ node --check 语法OK');
} catch (e) {
  console.log('❌ 语法错误:');
  console.log(e.stderr.toString());
  console.log(e.stdout.toString());
}
