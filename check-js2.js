const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'server/public/admin/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const scriptRegex = /<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;
const m = scriptRegex.exec(html);
const code = m[1];

// 详细检查每一行
const lines = code.split('\n');
for (let i = 1; i <= lines.length; i++) {
  try {
    new Function(lines.slice(0, i).join('\n'));
  } catch (e) {
    if (e.name === 'SyntaxError') {
      console.log(`第 ${i} 行出现首个语法错误: ${e.message}`);
      console.log('上下文:');
      const start = Math.max(0, i - 5);
      const end = Math.min(lines.length, i + 2);
      for (let j = start; j < end; j++) {
        const marker = (j + 1 === i) ? '👉 ' : '   ';
        console.log(marker + String(j+1).padStart(4) + '| ' + lines[j]);
      }
      // 尝试找具体字符位置
      try {
        new Function(lines.slice(0, i).join('\n'));
      } catch (e2) {
        const pm = e2.message.match(/position (\d+)/);
        if (pm) {
          console.log(`\n位置 ${pm[1]} 附近:`);
          const testCode = lines.slice(0, i).join('\n');
          const pos = parseInt(pm[1]);
          console.log('...' + testCode.substring(Math.max(0, pos-30), pos+30) + '...');
          console.log(' '.repeat(33) + '↑ 这里');
        }
      }
      break;
    }
  }
}
