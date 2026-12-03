// Triangle budget report for code-built characters (no browser needed).
// Builds the character in a Node sandbox with a stub canvas and lists triangles by part.
// Run: node tests/tri-budget.js [maharaja] [budget]
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const name = (process.argv[2] || 'maharaja').toLowerCase(), budget = +process.argv[3] || 25000;

const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop: noop }) : noop, set: (t, k, v) => { t[k] = v; return true; } });
const sandbox = {
  console, Math, Date, Float32Array, Uint32Array, Uint16Array, Int32Array, Uint8Array, Array, Object, Map, Set, Promise, Proxy, Symbol, JSON, Number, String, Boolean, Error, parseFloat, parseInt, isFinite,
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {}, addEventListener: noop }), createElementNS: () => ({ style: {} }) },
  navigator: { userAgent: 'node' }, self: null, requestAnimationFrame: noop
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
['vendor/three.min.js', 'js/Core.js', 'js/characters/CharacterKit.js', 'js/characters/Maharaja.js', 'js/characters/Maharani.js', 'js/characters/Horse.js', 'js/characters/Warrior.js', 'js/characters/Ratha.js', 'js/characters/Ashwarohi.js', 'js/characters/Padati.js', 'js/characters/Gaja.js'].filter(f => fs.existsSync(path.join(ROOT, f))).forEach(load);

const T = sandbox.THREE;
const CH = sandbox.Characters;
const ch = { maharaja: CH.Maharaja, maharani: CH.Maharani, ratha: CH.Ratha, ashwarohi: CH.Ashwarohi, padati: CH.Padati, gaja: CH.Gaja }[name];
if (!ch) { console.log('unknown character ' + name); process.exit(1); }
const built = ch.build('white');

const tris = g => g.index ? g.index.count / 3 : g.attributes.position.count / 3;
let total = 0, meshes = 0;
const byPart = new Map(), byType = new Map(), top = [];
// part = nearest named ancestor joint (pelvis, chest, head, ...) plus side for limbs
const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
let hidden = 0;
built.group.traverse(o => {
  if (!o.isMesh) return;
  if (!visible(o)) { hidden += tris(o.geometry); return; }   // only what renders counts against the budget
  const n = tris(o.geometry); total += n; meshes++;
  let p = o.parent, part = '';
  while (p && !part) { if (p.name) part = p.name; p = p.parent; }
  let q = o.parent, limb = '';
  for (const [k, j] of Object.entries(built.joints)) { if (j && j.isObject3D && (o.parent === j)) limb = k; }
  const key = (limb || part || 'root');
  byPart.set(key, (byPart.get(key) || 0) + n);
  const ty = o.geometry.type || 'BufferGeometry';
  byType.set(ty, (byType.get(ty) || 0) + n);
  top.push([n, ty, key]);
});
const fmt = m => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${String(Math.round(v)).padStart(7)}  ${k}`).join('\n');
console.log(`${name}: ${Math.round(total)} visible triangles, ${meshes} meshes (budget ${budget}) ${total <= budget ? 'OK' : 'OVER x' + (total / budget).toFixed(2)}; ${Math.round(hidden)} more in hidden pose props`);
console.log('by joint:\n' + fmt(byPart));
console.log('by geometry type:\n' + fmt(byType));
console.log('largest meshes:\n' + top.sort((a, b) => b[0] - a[0]).slice(0, 25).map(([n, t, k]) => `  ${String(Math.round(n)).padStart(7)}  ${t.padEnd(22)} ${k}`).join('\n'));
process.exit(total <= budget ? 0 : 2);
