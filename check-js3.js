const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'server/public/admin/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const scriptRegex = /<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;
const m = scriptRegex.exec(html);
const code = m[1];

try {
  new Function(code);
  console.log('✅ 整个script块语法OK');
} catch (e) {
  console.log('❌ 语法错误:', e.message);
  console.log('错误堆栈:', e.stack);
  
  // 尝试从错误信息解析位置
  const posMatch = e.message.match(/position (\d+)/);
  if (posMatch) {
    const pos = parseInt(posMatch[1]);
    // 换算行号
    const before = code.substring(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    console.log(`\n大约在第 ${line} 行, 第 ${col} 列`);
    const lines = code.split('\n');
    const start = Math.max(0, line - 5);
    const end = Math.min(lines.length, line + 2);
    for (let j = start; j < end; j++) {
      const marker = (j + 1 === line) ? '👉 ' : '   ';
      console.log(marker + String(j+1).padStart(4) + '| ' + lines[j].substring(0, 150));
      if (j + 1 === line) {
        console.log('      '.padStart(col + 6) + '↑');
      }
    }
  }
}
