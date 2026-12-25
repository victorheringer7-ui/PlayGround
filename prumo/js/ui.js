// Todo texto entra como nó de texto: nenhum conteúdo de arquivo vira HTML.
const SVGNS = 'http://www.w3.org/2000/svg';
function build(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return el;
}
export const h = (t, p, ...k) => { const el = document.createElement(t); build(el, p, k); if (t === 'select' && p?.value != null) el.value = p.value; return el; };
export const svg = (t, p, ...k) => build(document.createElementNS(SVGNS, t), p, k);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const brl = c => BRL.format((c || 0) / 100), brl0 = c => BRL0.format(Math.round((c || 0) / 100));
export const dec = (n, d = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const pct = n => dec(n) + '%';
export const dia = iso => iso ? iso.split('-').reverse().join('/') : '';
export const mesNome = ym => { const s = new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
export const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

let tt; export function toast(msg, erro) { const t = document.getElementById('toast'); t.className = erro ? 'erro' : ''; t.textContent = msg; clearTimeout(tt); tt = setTimeout(() => { t.textContent = ''; }, erro ? 8000 : 4500); }
let nd = 0; export const campo = (rotulo, el, dica) => { const id = dica && 'dica' + ++nd; if (id) el.setAttribute('aria-describedby', id); return h('div', { class: 'campo' }, h('label', null, h('span', null, rotulo), el), dica && h('small', { class: 'mudo peq', id }, dica)); };

/** Janela com formulário. `onOk` pode lançar erro: a mensagem aparece na própria janela. */
export function janela(titulo, corpo, { ok = 'Salvar', perigo, onOk, cancelar = 'Cancelar' }) {
  return new Promise(res => {
    const err = h('div', { role: 'alert' }), go = h('button', { class: 'bt ' + (perigo ? 'perigo' : 'pri') }, ok);
    const d = h('dialog', { 'aria-label': titulo }, h('form', { class: 'pilha', onsubmit: async e => {
      e.preventDefault(); go.disabled = true; err.replaceChildren();
      try { await onOk?.(new FormData(e.target)); d.close('ok'); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); go.disabled = false; }
    } }, h('h2', null, titulo), corpo, err, h('div', { class: 'linha' }, go, cancelar && h('button', { type: 'button', class: 'bt txt', onclick: () => d.close() }, cancelar))));
    if (!cancelar) d.addEventListener('cancel', e => e.preventDefault());
    d.addEventListener('close', () => { d.remove(); res(d.returnValue === 'ok'); });
    document.body.append(d); d.showModal();
  });
}
export const confirmar = (t, texto, ok, perigo = true) => janela(t, h('p', null, texto), { ok, perigo });
export function baixar(nome, texto, tipo) { const u = URL.createObjectURL(new Blob([texto], { type: tipo })), a = h('a', { href: u, download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }

const P = { painel: 'M3 13h6V3H3zM11 17h6V9h-6zM3 17h6v-2H3zM11 7h6V3h-6z', relatorio: 'M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 14h5', lista: 'M3 5h14M3 10h14M3 15h14', importar: 'M10 3v9M6 8.500l4 4 4-4M3 16h14', centros: 'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z', carteira: 'M3 6h14v11H3zM7 6V3h6v3M3 11h14', perfil: 'M4 4h12M10 4v6M7 10h6v2l-3 6-3-6z', cadeado: 'M4 9h12v8H4zM6.500 9V6.500a3.500 3.500 0 0 1 7 0V9' };
export const icone = n => svg('svg', { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: P[n] }));

/* ---------- Gráficos ---------- */
let dica; const mostra = (e, t) => { dica ||= document.body.appendChild(h('div', { class: 'dica' })); dica.hidden = false; dica.textContent = t; const r = dica.getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(), x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top; dica.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + 'px'; dica.style.top = Math.max(6, y - r.height - 10) + 'px'; };
export const some = () => { if (dica) dica.hidden = true; };
const comDica = t => ({ onpointermove: e => mostra(e, t), onpointerleave: some, onfocus: e => mostra(e, t), onblur: some });

/** Barras horizontais. item: {nome, valor, texto, dica, faixa:[min,max], onclick} */
export function barras(itens, max = Math.max(1, ...itens.map(i => i.valor))) {
  return h('div', { class: 'barras' }, itens.map(i => h(i.onclick ? 'button' : 'div', { class: 'barra', onclick: i.onclick && (() => { some(); i.onclick(); }), ...comDica(i.dica || `${i.nome}: ${i.texto}`) },
    h('span', null, i.nome), h('span', { class: 'trilho' }, i.faixa && h('b', { style: { left: i.faixa[0] / max * 100 + '%', width: (i.faixa[1] - i.faixa[0]) / max * 100 + '%' } }), i.valor > 0 && h('i', { style: { width: Math.min(100, i.valor / max * 100) + '%' } })), h('span', { class: 'num' }, i.texto))));
}
/** Entradas e gastos por mês. dados: [{ym, a, b}] */
export function colunas(dados, nA, nB) {
  const W = innerWidth < 640 ? 330 : 520, H = 210, L = 52, B = 26, T = 8, top = Math.max(1, ...dados.flatMap(d => [d.a, d.b])) / 100, p = 10 ** Math.floor(Math.log10(top)), step = [1, 2, 2.5, 5, 10].map(m => m * p / 2).find(s => s * 4 >= top) || p * 5, max = step * Math.ceil(top / step);
  const y = v => T + (H - T - B) * (1 - Math.max(0, v) / 100 / max), slot = (W - L) / dados.length, w = Math.min(22, slot / 2 - 5);
  const g = svg('svg', { class: 'graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${nA} e ${nB} por mês` });
  for (let v = 0; v <= max + 1e-6; v += step) g.append(svg('line', { x1: L, x2: W, y1: y(v * 100), y2: y(v * 100), stroke: '#D5DEE5' }), svg('text', { x: L - 8, y: y(v * 100) + 4, 'text-anchor': 'end' }, v >= 1000 ? dec(v / 1000) + ' mil' : dec(v, 0)));
  const bar = (x, v, c) => { const t = y(v), b = y(0), r = Math.min(4, b - t); return b - t < 0.5 ? null : svg('path', { d: `M${x} ${b}V${t + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z`, fill: c }); };
  dados.forEach((d, i) => { const cx = L + slot * (i + 0.5), n = [d.a, d.b].map((v, k) => bar(k ? cx + 1 : cx - w - 1, v, k ? '#B87A12' : '#1F5FA8')).filter(Boolean);
    g.append(svg('g', { tabindex: 0, ...comDica(`${mesNome(d.ym)}\n${nA}: ${brl(d.a)}\n${nB}: ${brl(d.b)}`) }, svg('rect', { x: cx - slot / 2, y: 0, width: slot, height: H, fill: 'transparent' }), ...n, svg('text', { x: cx, y: H - 7, 'text-anchor': 'middle' }, new Date(d.ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')))); });
  return h('div', { class: 'pilha j' }, h('div', { class: 'legenda' }, h('span', null, h('i'), nA), h('span', null, h('i', { class: 'b' }), nB)), g, tabela(['Mês', nA, nB], dados.map(d => [mesNome(d.ym), brl(d.a), brl(d.b)])));
}
export const tabela = (cols, linhas) => h('details', { class: 'nao-print' }, h('summary', null, 'Ver em tabela'), h('div', { class: 'rola' }, h('table', null, h('thead', null, h('tr', null, cols.map((c, i) => h('th', { class: i ? 'num' : null }, c)))), h('tbody', null, linhas.map(l => h('tr', null, l.map((c, i) => h('td', { class: i ? 'num' : null }, c))))))));

/** O prumo: o fio pende sobre a escala de risco e mostra se a carteira está dentro do teto do perfil. */
export function prumo({ risco, teto, perfil, claro }) {
  const W = innerWidth < 640 ? 330 : 520, x = v => 24 + (v - 0) / 5 * (W - 48), Y = 118, fio = claro ? '#fff' : '#15293C', dentro = teto == null || risco <= teto;
  const g = svg('svg', { class: 'graf' + (claro ? ' claro' : ''), viewBox: `0 0 ${W} 164`, role: 'img', 'aria-label': `Risco da carteira ${dec(risco, 2)} em escala até 5${teto ? `; teto do perfil ${perfil}: ${dec(teto)}` : ''}` });
  g.append(svg('rect', { x: x(0), y: Y - 5, width: x(5) - x(0), height: 10, rx: 3, fill: claro ? '#ffffff26' : '#E1E8EE' }));
  if (teto) g.append(svg('rect', { x: x(0), y: Y - 5, width: x(teto) - x(0), height: 10, rx: 3, fill: claro ? '#8DB9E8' : '#8FB6DF' }), svg('line', { x1: x(teto), x2: x(teto), y1: Y - 20, y2: Y + 12, stroke: fio, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), svg('text', { x: teto > 4 ? x(teto) - 7 : x(teto) + 7, y: Y - 13, 'text-anchor': teto > 4 ? 'end' : 'start'}, `teto ${perfil.toLowerCase()}`));
  for (let i = 0; i <= 5; i++) g.append(svg('line', { x1: x(i), x2: x(i), y1: Y + 9, y2: Y + 15, stroke: claro ? '#C9D9E8' : '#526779' }), svg('text', { x: x(i), y: Y + 31, 'text-anchor': 'middle'}, i));
  const px = x(risco); g.append(svg('line', { x1: Math.max(12, px - 26), x2: Math.min(W - 12, px + 26), y1: 8, y2: 8, stroke: fio, 'stroke-width': 3, 'stroke-linecap': 'round' }), svg('line', { x1: px, x2: px, y1: 8, y2: 70, stroke: fio, 'stroke-width': 1.5 }), svg('path', { d: `M${px - 10} 70h20v9l-10 33-10-33z`, fill: claro ? '#D9A441' : '#B87A12', stroke: claro ? '#173B63' : '#fff', 'stroke-width': 2 }));
  if (claro) return g;
  return h('div', { class: 'pilha j' }, h('p', null, h('strong', null, `Risco ${dec(risco, 2)} de 5${teto ? dentro ? ', dentro do teto' : ', acima do teto' : ''}`)), g);
}
