// Syntax-check every game script (js/, js/terrain/, js/characters/, js/inspect/). Run: node tests/syntax.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0;
for (const sub of ['../js', '../js/terrain', '../js/characters', '../js/inspect']) {
  const dir = path.join(__dirname, sub);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
    try { new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f }); console.log('ok   ' + path.join(sub, f).slice(3)); }
    catch (e) { bad++; console.log('FAIL ' + f + ': ' + e.message); }
  }
}
process.exit(bad ? 1 : 0);
