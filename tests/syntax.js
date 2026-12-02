// Syntax-check every game script. Run: node tests/syntax.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '../js'); let bad = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
  try { new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f }); console.log('ok   ' + f); }
  catch (e) { bad++; console.log('FAIL ' + f + ': ' + e.message); }
}
process.exit(bad ? 1 : 0);
