const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'server/public/admin/index.html');
console.log('检查文件:', htmlPath);
const html = fs.readFileSync(htmlPath, 'utf8');

const scriptRegex = /<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;
const scripts = [];
let m;
while ((m = scriptRegex.exec(html)) !== null) {
  scripts.push(m[1]);
}

console.log('发现', scripts.length, '个内联script块');

scripts.forEach((code, i) => {
  if (code.trim().length < 200) {
    console.log(`\nScript ${i}: 跳过 (length=${code.length})`);
    return;
  }
  
  try {
    new Function(code);
    console.log(`\n✅ Script ${i}: OK (length=${code.length})`);
  } catch (e) {
    console.log(`\n❌ Script ${i}: ERROR -`, e.message);
    const lines = code.split('\n');
    
    // 尝试二分查找第一个出错行
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      try {
        new Function(lines.slice(0, mid).join('\n'));
        lo = mid + 1;
      } catch (e2) {
        hi = mid;
      }
    }
    console.log('   首个语法错误约在第', lo, '行');
    const start = Math.max(0, lo - 3);
    const end = Math.min(lines.length, lo + 3);
    for (let j = start; j < end; j++) {
      const marker = (j + 1 === lo) ? '👉 ' : '   ';
      console.log(marker + (j + 1) + ': ' + lines[j].substring(0, 120));
    }
  }
});
