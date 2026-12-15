// Proof that a tidy-up changed nothing: compares two built pages (for example the page before and after moving code between files).
//
//   node tools/same-program.cjs <old page.html> <new page.html>
//
// It passes only when
//   1. the page outside styles and scripts is the same text (the Content-Security-Policy line is left out: it holds the script hashes),
//   2. every script is the same program: the same parsed code, statement by statement, in the same order.
//      Layout, brackets around a chain of && or ||, and where an action sits in the action table (A) do not count;
//      each action must still have exactly the same code, be a plain function, and the table must exist before anything is added to it,
//   3. the browser reads exactly the same style rules, in the same order, from both pages.
// Needs acorn and playwright (npm install --no-save acorn playwright). CHROME=/path/to/chrome uses an installed browser.
const fs = require('fs'); const path = require('path');
const need = n => { try { return require(n) } catch (e) { return require(path.join(process.env.NODE_TOOLS || '/opt/node-tools/node_modules', n)) } };
const acorn = need('acorn');
const [oldF, newF] = process.argv.slice(2);
if (!oldF || !newF) { console.log('usage: node tools/same-program.cjs <old page> <new page>'); process.exit(2) }
let bad = 0; const say = m => { console.log('DIFFERENT: ' + m); bad++ };

const parts = html => {
  const scripts = [], styles = [];
  let rest = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  rest = rest.replace(/<script>([\s\S]*?)<\/script>/g, (m, s) => { scripts.push(s); return '<script></script>' });
  rest = rest.replace(/<style>([\s\S]*?)<\/style>/g, (m, s) => { styles.push(s); return '<style></style>' });
  return { rest, scripts, styles };
};

// ---- code ----
const flat = (n, op, out) => { if (n && n.type === 'LogicalExpression' && n.operator === op) { flat(n.left, op, out); flat(n.right, op, out) } else out.push(strip(n)); return out };
const strip = n => {
  if (Array.isArray(n)) return n.map(strip);
  if (n && typeof n === 'object') {
    // a && (b && c) and (a && b) && c run the same things in the same order; the formatter drops such brackets
    if (n.type === 'LogicalExpression') return { type: 'Logical', operator: n.operator, operands: flat(n, n.operator, []) };
    const o = {};
    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'loc' || k === 'range') continue;
      if (k === 'raw' && n.type === 'Literal') continue;
      o[k] = typeof n[k] === 'bigint' ? String(n[k]) : strip(n[k]);
    }
    if (n.type === 'Literal' && n.regex) delete o.value;
    return o;
  }
  return n;
};
const isTable = n => n.type === 'VariableDeclaration' && n.declarations.length === 1 && n.declarations[0].id.name === 'A' && n.declarations[0].init && n.declarations[0].init.type === 'ObjectExpression';
const isAdd = n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression' && n.expression.callee.object.name === 'Object' && n.expression.callee.property.name === 'assign' && n.expression.arguments.length === 2 && n.expression.arguments[0].type === 'Identifier' && n.expression.arguments[0].name === 'A' && n.expression.arguments[1].type === 'ObjectExpression';
// does a statement use the name A outside any function body, that is, while the page loads?
const readsA = n => {
  let hit = false;
  const w = x => {
    if (!x || typeof x !== 'object' || hit) return;
    if (Array.isArray(x)) return x.forEach(w);
    if (x.type === 'FunctionDeclaration' || x.type === 'FunctionExpression' || x.type === 'ArrowFunctionExpression') return;
    if (x.type === 'Identifier' && x.name === 'A') { hit = true; return }
    if (x.type === 'MemberExpression') { w(x.object); if (x.computed) w(x.property); return }
    if (x.type === 'Property') { if (x.computed) w(x.key); w(x.value); return }
    for (const k of Object.keys(x)) if (k !== 'type') w(x[k]);
  };
  w(n); return hit;
};
const program = (src, name) => {
  const top = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' }).body;
  // the app sits in one block { ... } so its names stay out of the global scope; statements of that block are compared one by one
  const body = []; top.forEach(n => { if (n.type === 'BlockStatement') { body.push({ type: 'BlockStart' }); n.body.forEach(x => body.push(x)); body.push({ type: 'BlockEnd' }) } else body.push(n) });
  const acts = {}, rest = []; let table = false, editor = false;
  body.forEach((n, i) => {
    if (n.type === 'VariableDeclaration' && n.declarations.some(x => x.id.name === 'editor')) editor = true;
    if (isTable(n) || isAdd(n)) {
      if (isTable(n)) { if (table) say(name + ': two action tables'); table = true } else if (!table) say(name + ': something is added to the action table before the table exists');
      for (const p of isTable(n) ? n.declarations[0].init.properties : n.expression.arguments[1].properties) {
        if (p.type !== 'Property' || p.computed || p.kind !== 'init') { say(name + ': odd entry in the action table'); continue }
        const k = p.key.name || p.key.value, v = p.value;
        if (acts[k]) say(name + ': action defined twice: ' + k);
        const fn = v.type === 'ArrowFunctionExpression' || v.type === 'FunctionExpression';
        const ed = v.type === 'CallExpression' && v.callee.name === 'editor' && v.arguments.every(a => a.type === 'Literal');
        const cl = v.type === 'Identifier' && v.name === 'close';
        if (!fn && !ed && !cl) say(name + ': action ' + k + ' is not a plain function, so moving it could change when its code runs');
        if (ed && !editor) say(name + ': action ' + k + ' uses editor() before editor exists');
        acts[k] = JSON.stringify(strip(v));
      }
    } else {
      if (readsA(n)) say(name + ': statement ' + i + ' uses the action table while the page loads');
      rest.push(JSON.stringify(strip(n)));
    }
  });
  return { acts, rest };
};
const A = parts(fs.readFileSync(oldF, 'utf8')), B = parts(fs.readFileSync(newF, 'utf8'));
if (A.rest !== B.rest) { let i = 0; while (A.rest[i] === B.rest[i]) i++; say('the page outside styles and scripts, at character ' + i + ': ' + JSON.stringify(A.rest.slice(i, i + 80)) + ' / ' + JSON.stringify(B.rest.slice(i, i + 80))) }
if (A.scripts.length !== B.scripts.length) say('number of scripts ' + A.scripts.length + ' / ' + B.scripts.length);
let nActs = 0, nRest = 0;
for (let s = 0; s < Math.min(A.scripts.length, B.scripts.length); s++) {
  if (A.scripts[s] === B.scripts[s]) { nRest++; continue }
  const a = program(A.scripts[s], 'old script ' + (s + 1)), b = program(B.scripts[s], 'new script ' + (s + 1));
  const ka = Object.keys(a.acts).sort(), kb = Object.keys(b.acts).sort();
  if (ka.join() !== kb.join()) say('script ' + (s + 1) + ': action names differ: ' + ka.filter(k => !(k in b.acts)).concat(kb.filter(k => !(k in a.acts))).join(' '));
  for (const k of ka) if (k in b.acts && a.acts[k] !== b.acts[k]) say('script ' + (s + 1) + ': action ' + k + ' has different code');
  if (a.rest.length !== b.rest.length) say('script ' + (s + 1) + ': ' + a.rest.length + ' statements before, ' + b.rest.length + ' after');
  for (let i = 0; i < Math.min(a.rest.length, b.rest.length); i++) if (a.rest[i] !== b.rest[i]) { say('script ' + (s + 1) + ': statement ' + i + ' differs: ' + a.rest[i].slice(0, 160) + ' / ' + b.rest[i].slice(0, 160)); break }
  nActs += ka.length; nRest += a.rest.length;
}

// ---- styles, as the browser reads them ----
(async () => {
  const { chromium } = need('playwright');
  const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const rules = async styles => {
    const pg = await br.newPage();
    await pg.setContent('<!DOCTYPE html><html><head>' + styles.map(s => '<style>' + s + '</style>').join('') + '</head><body></body></html>');
    // The browser keeps a value that holds var(...) or belongs to a custom property (--name) as it was typed, so
    // "color-mix(in srgb,var(--acc) 70%,transparent)" and "color-mix(in srgb, var(--acc) 70%, transparent)", or ".94" and "0.94",
    // would look different although they mean the same. Outside quoted text, spaces next to commas, brackets, * and / and a missing
    // zero before a decimal point are therefore left out of the comparison.
    const r = await pg.evaluate(() => {
      const norm = t => t.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/).map((seg, i) => i % 2 ? seg : seg.replace(/\s+/g, ' ').replace(/ ?([,()*/]) ?/g, '$1').replace(/(^|[^\w.#-])\.(\d)/g, '$10.$2')).join('');
      // selectors are compared exactly as the browser reports them; only the values inside { } are compared loosely
      const one = x => {
        if (x.selectorText !== undefined && x.style && !(x.cssRules && x.cssRules.length)) return x.selectorText + ' {' + norm(x.style.cssText) + '}';
        if (x.conditionText !== undefined && x.cssRules) return '@' + x.constructor.name + ' ' + x.conditionText + ' {' + [...x.cssRules].map(one).join(' ') + '}';
        return norm(x.cssText);
      };
      return [...document.styleSheets].flatMap(sh => [...sh.cssRules].map(one));
    });
    await pg.close(); return r;
  };
  const ra = await rules(A.styles), rb = await rules(B.styles);
  await br.close();
  if (ra.length !== rb.length) say('style rules: ' + ra.length + ' before, ' + rb.length + ' after');
  for (let i = 0; i < Math.min(ra.length, rb.length); i++) if (ra[i] !== rb[i]) { say('style rule ' + i + ': ' + ra[i].slice(0, 200) + ' / ' + rb[i].slice(0, 200)); break }
  console.log(bad ? 'NOT THE SAME (' + bad + ')' : 'SAME PAGE: text outside styles and scripts identical, ' + A.scripts.length + ' scripts (' + nActs + ' actions and ' + nRest + ' other statements identical, same order), ' + ra.length + ' style rules identical, same order');
  process.exit(bad ? 1 : 0);
})();
