// tiny grep helper: node tests/grep.js <pattern> [files...]  -> writes tests/grep.txt
const fs = require('fs'), path = require('path');
const [pat, ...files] = process.argv.slice(2);
const re = new RegExp(pat); const out = [];
for (const f of files) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (re.test(l)) out.push(`${path.basename(f)}:${i + 1}: ${l.trim().slice(0, 160)}`); });
fs.writeFileSync(path.join(__dirname, 'grep.txt'), out.join('\n') || '(no matches)');
