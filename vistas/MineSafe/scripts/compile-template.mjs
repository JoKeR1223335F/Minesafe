// Convierte la plantilla original (sc-for / sc-if / {{ expr }}) a JSX de React.
// Uso: npm run compile  -> genera src/view.jsx
import fs from 'node:fs';
import { parseDocument } from 'htmlparser2';

let src = fs.readFileSync(new URL('./template.src.html', import.meta.url), 'utf8');
src = src.replace(/^\s*<\/helmet>/, '').replace(/<\/x-dc>\s*$/, '');

const doc = parseDocument(src, { lowerCaseTags: true, lowerCaseAttributeNames: true, recognizeSelfClosing: false });

/* ---------- expresiones ---------- */
const unbrace = (v) => String(v || '').replace(/^\s*\{\{([\s\S]+?)\}\}\s*$/, '$1');
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*/;
function wraps(e) { let d = 0; for (let i = 0; i < e.length - 1; i++) { if (e[i] === '(') d++; else if (e[i] === ')') { d--; if (d === 0) return false; } } return true; }
function topEq(e) {
  let d = 0;
  for (let i = 0; i < e.length; i++) {
    const c = e[i];
    if (c === '[' || c === '(') d++; else if (c === ']' || c === ')') d--;
    else if (d === 0 && (c === '=' || c === '!') && e[i + 1] === '=') {
      if (i > 0 && (e[i - 1] === '=' || e[i - 1] === '!')) continue;
      if (!e.slice(0, i).trim()) continue;
      return { i, op: e[i + 2] === '=' ? c + '==' : c + '=' };
    }
  }
  return null;
}
function expr(s, scope) {
  s = String(s).trim();
  if (!s) return 'undefined';
  if (s[0] === '(' && s[s.length - 1] === ')' && wraps(s)) return '(' + expr(s.slice(1, -1), scope) + ')';
  const eq = topEq(s);
  if (eq) return '(' + expr(s.slice(0, eq.i), scope) + ' ' + eq.op + ' ' + expr(s.slice(eq.i + eq.op.length), scope) + ')';
  if (s[0] === '!') return '!' + expr(s.slice(1), scope);
  if (['true', 'false', 'null', 'undefined'].includes(s)) return s;
  if (/^-?\d+(\.\d+)?$/.test(s)) return s;
  if (s.length >= 2 && (s[0] === '"' || s[0] === "'") && s[s.length - 1] === s[0]) return JSON.stringify(s.slice(1, -1));
  const head = s.match(IDENT);
  if (!head) return 'undefined';
  let out = scope.has(head[0]) ? head[0] : '$v.' + head[0];
  let i = head[0].length;
  while (i < s.length) {
    if (s[i] === '.') {
      const m = s.slice(i + 1).match(IDENT) || s.slice(i + 1).match(/^\d+/);
      if (!m) return 'undefined';
      out += /^\d/.test(m[0]) ? '?.[' + m[0] + ']' : '?.' + m[0];
      i += 1 + m[0].length;
    } else if (s[i] === '[') {
      let d = 1, j = i + 1;
      while (j < s.length && d > 0) { if (s[j] === '[') d++; else if (s[j] === ']') { d--; if (d === 0) break; } j++; }
      out += '?.[' + expr(s.slice(i + 1, j), scope) + ']';
      i = j + 1;
    } else return 'undefined';
  }
  return out;
}

/* ---------- atributos ---------- */
const EVENTS = { onclick: 'onClick', onchange: 'onChange', oninput: 'onInput', onkeydown: 'onKeyDown', onblur: 'onBlur', onfocus: 'onFocus', onsubmit: 'onSubmit' };
const kebabToCamel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function cssObj(css) {
  const o = {};
  for (const d of css.split(';')) {
    const i = d.indexOf(':'); if (i < 0) continue;
    const p = d.slice(0, i).trim();
    o[p.startsWith('--') ? p : kebabToCamel(p)] = d.slice(i + 1).trim();
  }
  return o;
}
function attrValue(raw, scope) {
  const whole = raw.match(/^\s*\{\{([\s\S]+?)\}\}\s*$/);
  if (whole) return { code: expr(whole[1], scope), dynamic: true };
  if (raw.includes('{{')) {
    const parts = raw.split(/\{\{([\s\S]+?)\}\}/g);
    const t = parts.map((p, i) => (i & 1 ? '${' + expr(p, scope) + ' ?? ""}' : p.replace(/[`\\$]/g, (c) => '\\' + c))).join('');
    return { code: '`' + t + '`', dynamic: true };
  }
  return { code: JSON.stringify(raw), dynamic: false, raw };
}

const INLINE = new Set('a abbr b bdi bdo br cite code del dfn em i ins kbd mark q s samp small span strike strong sub sup u var wbr'.split(' '));
const NOWS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'select', 'sc-raw-table', 'sc-raw-thead', 'sc-raw-tbody', 'sc-raw-tr', 'sc-raw-select']);
const unraw = (t) => t.replace(/^sc-raw-/, '');
const SVG_CAMEL = { 'text-anchor': 'textAnchor' };

function emitProps(el, scope) {
  const out = [];
  const pseudo = [];
  for (const [name0, value] of Object.entries(el.attribs)) {
    let name = name0;
    if (['list', 'as', 'hint-placeholder-count', 'hint-placeholder-val', 'data-dc-tpl'].includes(name)) continue;
    const v = attrValue(value, scope);
    if (name.startsWith('style-')) { pseudo.push(`$pseudo(${JSON.stringify(name.slice(6))}, ${v.code})`); continue; }
    if (name.startsWith('sc-camel-')) name = kebabToCamel(name.slice(9));
    else if (name === 'class') name = 'className';
    else if (name === 'for') name = 'htmlFor';
    else if (EVENTS[name]) name = EVENTS[name];
    else if (SVG_CAMEL[name]) name = SVG_CAMEL[name];

    if (name === 'style') out.push(v.dynamic ? `style={$css(${v.code})}` : `style={${JSON.stringify(cssObj(v.raw))}}`);
    else if (name === 'value') out.push(`value={${v.code} ?? ""}`);
    else if (name === 'checked') out.push(`checked={!!${v.code}}`);
    else if (!v.dynamic) out.push(`${name}=${JSON.stringify(v.raw)}`);
    else out.push(`${name}={${v.code}}`);
  }
  if (pseudo.length) {
    const extra = pseudo.join(', ');
    const cls = out.findIndex((o) => o.startsWith('className='));
    if (cls >= 0) {
      const base = out[cls].startsWith('className={') ? out[cls].slice(11, -1) : out[cls].slice(10);
      out[cls] = `className={$cx(${base}, ${extra})}`;
    } else out.push(`className={$cx(${extra})}`);
  }
  return out.length ? ' ' + out.join(' ') : '';
}

/* ---------- nodos ---------- */
const isInlineish = (n) => n && (n.type === 'text' || (n.type === 'tag' && INLINE.has(n.name)));
function text(node, parent, scope) {
  const t = node.data;
  if (!t.includes('{{')) {
    if (!t.trim()) {
      if (NOWS.has(parent?.name)) return '';
      if (t.includes('\n')) {
        const sib = parent ? parent.children : doc.children;
        const i = sib.indexOf(node);
        return isInlineish(sib[i - 1]) && isInlineish(sib[i + 1]) ? '{" "}' : '';
      }
      return t ? '{" "}' : '';
    }
    return '{' + JSON.stringify(t) + '}';
  }
  return t.split(/\{\{([\s\S]+?)\}\}/g).map((p, i) => {
    if (!(i & 1)) return p ? '{' + JSON.stringify(p) + '}' : '';
    return `{$t(${expr(p, scope)})}`;
  }).join('');
}

function walk(node, scope, parent) {
  if (node.type === 'text') return text(node, parent, scope);
  if (node.type !== 'tag') return '';
  const name = node.name;
  if (name === 'sc-for') {
    const as = node.attribs.as || 'item';
    const list = expr(unbrace(node.attribs.list), scope);
    const inner = new Set([...scope, as, '$index']);
    return `{$arr(${list}).map((${as}, $index) => <Fragment key={$index}>${children(node, inner)}</Fragment>)}`;
  }
  if (name === 'sc-if') {
    return `{${expr(unbrace(node.attribs.value), scope)} ? <>${children(node, scope)}</> : null}`;
  }
  const tag = unraw(name);
  const props = emitProps(node, scope);
  const kids = children(node, scope);
  return kids ? `<${tag}${props}>${kids}</${tag}>` : `<${tag}${props} />`;
}
function children(node, scope) {
  return node.children.map((c) => walk(c, scope, node)).join('');
}

const body = doc.children.map((c) => walk(c, new Set(), null)).join('');

const out = `// ARCHIVO GENERADO por scripts/compile-template.mjs desde scripts/template.src.html
// Para cambiar la interfaz edita la plantilla y ejecuta: npm run compile
import { Fragment } from 'react';
import { $t, $arr, $css, $cx, $pseudo } from './dc.jsx';

export default function View($v) {
  return (
    <>${body}</>
  );
}
`;
fs.writeFileSync(new URL('../src/view.jsx', import.meta.url), out);
console.log('view.jsx', out.length, 'bytes');
