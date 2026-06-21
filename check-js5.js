const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const htmlPath = path.join(__dirname, 'server/public/client/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const scriptRegex = /<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;
const scripts = [];
let m;
while ((m = scriptRegex.exec(html)) !== null) {
  scripts.push(m[1]);
}

console.log('用户端HTML: 发现', scripts.length, '个内联script块');

let hasError = false;
scripts.forEach((code, i) => {
  if (code.trim().length < 200) {
    console.log(`\nScript ${i}: 跳过 (length=${code.length})`);
    return;
  }

  const jsPath = `/tmp/client_script_${i}.js`;
  fs.writeFileSync(jsPath, code);

  try {
    execSync(`node --check ${jsPath}`, { stdio: 'pipe' });
    console.log(`\n✅ Script ${i}: OK (length=${code.length})`);
  } catch (e) {
    hasError = true;
    console.log(`\n❌ Script ${i}: ERROR`);
    console.log(e.stderr.toString());
  }
});

if (!hasError) console.log('\n🎉 用户端全部语法检查通过！');
