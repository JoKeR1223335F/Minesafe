// Mini-runtime que reemplaza al "dc-runtime" original del archivo standalone.
// Provee: DCLogic (clase base de la lógica), DCHost (puente a React) y los
// helpers que usa la vista generada (view.jsx).
import React from 'react';

/* ---------- helpers de la vista ---------- */
export const $t = (v) => (v === undefined || v === null || typeof v === 'boolean' ? null : v);
export const $arr = (v) => (Array.isArray(v) ? v : []);

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
export function $css(v) {
  if (v && typeof v === 'object') return v;
  if (typeof v !== 'string') return undefined;
  const o = {};
  for (const d of v.split(';')) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const p = d.slice(0, i).trim();
    o[p.startsWith('--') ? p : camel(p)] = d.slice(i + 1).trim();
  }
  return o;
}

export const $cx = (...a) => a.filter(Boolean).join(' ');

// style-hover="..." -> clase generada con regla :hover (!important), cacheada.
let sheet = null;
let n = 0;
const cache = new Map();
const importantify = (css) =>
  css.split(';').map((d) => d.trim()).filter(Boolean).map((d) => (/!important$/.test(d) ? d : d + ' !important')).join(';');
export function $pseudo(pseudo, css) {
  if (!css) return '';
  const k = pseudo + '|' + css;
  const hit = cache.get(k);
  if (hit) return hit;
  if (!sheet) {
    const el = document.createElement('style');
    document.head.appendChild(el);
    sheet = el.sheet;
  }
  const cls = 'scp' + (n++).toString(36);
  sheet.insertRule(`.${cls}:${pseudo}{${importantify(css)}}`, sheet.cssRules.length);
  cache.set(k, cls);
  return cls;
}

/* ---------- lógica ---------- */
export class DCLogic {
  constructor(props) {
    this.props = props || {};
    this.state = {};
    this.__host = null;
  }
  setState(update, cb) { this.__host && this.__host.__setLogicState(update, cb); }
  forceUpdate() { this.__host && this.__host.forceUpdate(); }
  componentDidMount() {}
  componentDidUpdate() {}
  componentWillUnmount() {}
  renderVals() { return {}; }
}

/* ---------- puente React ---------- */
export class DCHost extends React.Component {
  constructor(props) {
    super(props);
    this.logic = new props.logic(props.logicProps || {});
    this.logic.__host = this;
  }
  __setLogicState(update, cb) {
    const prev = this.logic.state;
    const patch = typeof update === 'function' ? update(prev) : update;
    this.logic.state = { ...prev, ...patch };
    this.forceUpdate(cb);
  }
  componentDidMount() { this.logic.componentDidMount(); }
  componentDidUpdate() { this.logic.componentDidUpdate(); }
  componentWillUnmount() { this.logic.componentWillUnmount(); }
  render() {
    const vals = { ...(this.logic.props || {}), ...(this.logic.renderVals() || {}) };
    return this.props.view(vals);
  }
}
