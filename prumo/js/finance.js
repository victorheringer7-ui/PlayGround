import { RECEITA, TRANSF, INVEST, uid } from './state.js';
import { plain } from './parsers.js';

/* ---------- Classificação ---------- */
const OUT = [
  [TRANSF, /mesma titularidade|entre contas|(pagamento|pagto|pgto|pag|debito aut\w*)\.? (de |da |do )?(fatura|cartao)|\bfatura (do )?cartao|pagamento recebido/],
  [INVEST, /\baplicacao\b|\baplic\b|\bresgate\b|\b(rdb|cdb|lci|lca)\b|tesouro direto|compra de (acoes|fii)|nota de corretagem|\bcorretora\b|\baporte\b/],
  ['impostos', /^das\b|\bdas (mei|simples)\b|\b(pagamento|pagto|pgto|pag)\.? (do )?das\b|\bpgmei\b|simples nacional|\b(iof|iptu|ipva|darf|inss|irpf|receita federal|licenciamento|multa|anuidade|tarifa|juros|encargos?|cesta de servicos)\b/],
  ['assinaturas', /netflix|spotify|amazon prime|prime video|disney|\bhbo\b|\bmax\b.*stream|youtube|globoplay|deezer|icloud|apple\.com|google (one|storage)|microsoft|openai|chatgpt|anthropic|adobe|paramount|crunchyroll/],
  ['saude', /farmacia|drogari|drogasil|droga ?raia|pague menos|panvel|hospital|clinica|laborat|dentista|odonto|unimed|amil\b|hapvida|medic[oa]|psicolog|academia|smart ?fit|gympass|wellhub/],
  ['educacao', /escola|colegio|faculdade|universidade|\bcurso\b|udemy|alura|livraria|papelaria|\bsenai\b|mensalidade escolar/],
  ['alimentacao', /ifood|rappi|ze delivery|restaurante|lanchonete|pizzaria|hamburg|padaria|panificadora|supermercado|mercado\b(?! ?(livre|pago))|mercearia|atacad|assai|carrefour|hortifruti|sacolao|acougue|cafeteria|\bcafe\b|sorvet|\bacai\b|churrascaria|mcdonald|burger king|subway|\bbar\b|bebidas/],
  ['transporte', /\buber\b|\b99 ?(app|pop|tecnologia)|\bposto\b|combustive|gasolina|ipiranga|\bshell\b|petrobras|estacionamento|pedagio|sem parar|veloe|conectcar|\bmetro\b|onibus|oficina|auto ?pecas|borrachari|localiza|seguro auto/],
  ['moradia', /aluguel|condominio|energia|eletric|\bluz\b|cemig|enel\b|\bcpfl\b|copel|light\b|celesc|neoenergia|equatorial|\bagua\b|saneamento|sabesp|copasa|sanepar|\bgas\b|ultragaz|liquigas|comgas|internet|\b(vivo|claro|tim|oi)\b|financiamento imob|leroy|material de construcao/],
  ['lazer', /cinema|ingresso|teatro|\bshow\b|hotel|pousada|airbnb|booking|latam|\bgol\b|azul linhas|decolar|viagem|passagem|steam|playstation|xbox|nintendo|\bclube\b|parque/],
];
const NOISE = /\b(compra|compras|no|na|de|do|da|dos|das|em|com|cartao|debito|credito|visa|mastercard|elo|pix|enviado|enviada|recebido|recebida|pelo|por|transferencia|transf|ted|doc|pagamento|pagto|pgto|efetuado|parcela|parc|via|qr|code|qrcode|br|bra|ltda|sa|me|eireli|cp|agencia|conta|banco)\b/g;

/** Identidade do estabelecimento: sem números, datas nem termos genéricos. */
export const merchantKey = d => plain(d).replace(/[^a-z ]+/g, ' ').replace(NOISE, ' ').split(/\s+/).filter(w => w.length > 1).slice(0, 4).join(' ');

export function classify(desc, amount, rules = []) {
  const key = merchantKey(desc), dir = amount > 0 ? 'in' : 'out';
  const r = rules.filter(r => r.dir === dir && (key === r.key || (r.key.length >= 4 && ` ${key} `.includes(` ${r.key} `)))).sort((a, b) => b.key.length - a.key.length)[0];
  if (r) return { cat: r.cat, review: false };
  const p = plain(desc);
  for (const [cat, rx] of OUT) if (rx.test(p) && (amount < 0 || cat === TRANSF || cat === INVEST)) return { cat, review: false };
  if (amount > 0) return /estorno|reembolso|cashback/.test(p) ? { cat: 'outros', review: true } : { cat: RECEITA, review: false };
  return { cat: 'outros', review: true };
}

/** Corrige um lançamento, aprende a regra e aplica aos parecidos que ainda não foram corrigidos à mão. */
export function recategorize(state, id, cat) {
  const t = state.tx.find(x => x.id === id); if (!t) return 0;
  t.cat = cat; t.review = false; t.manual = true;
  const key = merchantKey(t.desc), dir = t.amount > 0 ? 'in' : 'out'; if (key.length < 3) return 0;
  state.rules = [...state.rules.filter(r => !(r.key === key && r.dir === dir)), { key, dir, cat }];
  let n = 0;
  for (const x of state.tx) if (!x.manual && (x.amount > 0 ? 'in' : 'out') === dir && merchantKey(x.desc) === key) { if (x.cat !== cat) n++; x.cat = cat; x.review = false; }
  return n;
}

/* ---------- Importação ---------- */
function counter(account) {
  const seen = new Map(), n = k => { const c = (seen.get(k) || 0) + 1; seen.set(k, c); return `${k}#${c}`; };
  return t => { const base = `${account}|${t.date}|${t.amount}|`; return [n(base + 'd:' + plain(t.desc).replace(/\s+/g, ' ')), t.fitid ? n(base + 'f:' + t.fitid) : null]; };
}
/** Marca repetidos em relação ao que já foi gravado. Compras iguais no mesmo dia contam por ocorrência. */
export function markDuplicates(state, account, tx) {
  const have = new Set(), a = counter(account), b = counter(account);
  for (const t of state.tx) if (t.account === account) for (const k of a(t)) if (k) have.add(k);
  return tx.map(t => ({ ...t, dup: b(t).some(k => k && have.has(k)) }));
}
/** Compara o saldo do arquivo com o saldo da importação anterior mais os lançamentos do intervalo. */
export function checkBalance(state, account, rows, balance, date) {
  if (balance === null || !date) return null;
  const base = state.imports.filter(i => i.account === account && i.balance !== null && i.balanceDate && i.balanceDate < date).sort((x, y) => y.balanceDate.localeCompare(x.balanceDate))[0];
  if (!base) return null;
  const sum = [...state.tx.filter(t => t.account === account), ...rows.filter(r => !r.dup)].filter(t => t.date > base.balanceDate && t.date <= date).reduce((s, t) => s + t.amount, 0);
  return { expected: base.balance + sum, diff: balance - base.balance - sum };
}
export function commitStatement(state, st, rows, file) {
  const id = uid(), ex = state.accounts.find(a => a.name === st.account);
  if (ex) { ex.type = st.type; ex.ext ||= st.ext; } else state.accounts.push({ name: st.account, type: st.type, ext: st.ext });
  for (const r of rows) state.tx.push({ id: uid(), date: r.date, desc: r.desc, amount: r.amount, cat: r.cat, account: st.account, fitid: r.fitid || '', importId: id, review: r.review, manual: false });
  state.imports.push({ id, file, at: new Date().toISOString(), kind: 'extrato', account: st.account, count: rows.length, balance: st.balance ?? null, balanceDate: st.balanceDate || '' });
}
export function commitAssets(state, assets, refDate, file, b3) {
  const key = a => plain(a.name) + '|' + plain(a.inst), old = new Map(state.assets.filter(a => a.source === 'b3').map(a => [key(a), a]));
  if (b3) state.assets = state.assets.filter(a => a.source !== 'b3');
  for (const a of assets) state.assets.push({ ...a, id: uid(), refDate, liquid: old.get(key(a))?.liquid ?? a.liquid, issue: a.issue || old.get(key(a))?.issue || '' });
  state.imports.push({ id: uid(), file, at: new Date().toISOString(), kind: 'carteira', account: '', count: assets.length, balance: null, balanceDate: '' });
}

/* ---------- Dados fictícios ---------- */
export const DEMO_FILES = ['extrato-exemplo.ofx', 'cartao-nubank-exemplo.csv', 'posicao-b3-exemplo.xlsx'], DEMO_REF = '2026-11-30';
export const DEMO_PROFILE = { prazo: 2, finalidade: 2, perda: 2, renda: 3, reserva: 2, necessidade: 2, produtos: 2, experiencia: 2, frequencia: 1 };
/** Marca como fictício o que foi incluído depois do ponto `antes` (tamanhos das listas; `perfil`: o perfil também é do exemplo). */
export function markDemo(state, antes) {
  const imps = state.imports.slice(antes.imports), ids = new Set(imps.map(i => i.id)), contas = new Set(imps.map(i => i.account));
  for (const i of imps) i.demo = true;
  for (const t of state.tx) if (ids.has(t.importId)) t.demo = true;
  for (const a of state.assets.slice(antes.assets)) a.demo = true;
  for (const a of state.accounts.slice(antes.accounts)) if (contas.has(a.name)) a.demo = true;
  if (antes.perfil && state.profile) state.profile.demo = true;
  state.demo = true;
}
/** Remove só os dados fictícios; o que a pessoa importou ou cadastrou continua. Devolve quantos itens saíram. */
export function removeDemo(state) {
  const marcado = [state.tx, state.assets, state.imports].some(l => l.some(x => x.demo)), antigo = !marcado; // cofres de antes da marcação
  const doExemplo = i => i.demo || (antigo && DEMO_FILES.includes(i.file)), imps = state.imports.filter(doExemplo), ids = new Set(imps.map(i => i.id));
  const b3Exemplo = antigo && imps.some(i => i.file === 'posicao-b3-exemplo.xlsx');
  const n = { tx: state.tx.length, assets: state.assets.length };
  state.tx = state.tx.filter(t => !(t.demo || (antigo && ids.has(t.importId))));
  state.assets = state.assets.filter(a => !(a.demo || (b3Exemplo && a.source === 'b3' && a.refDate === DEMO_REF)));
  state.imports = state.imports.filter(i => !doExemplo(i));
  const contas = new Set(imps.map(i => i.account)), usadas = new Set(state.tx.map(t => t.account));
  state.accounts = state.accounts.filter(a => usadas.has(a.name) || !(a.demo || contas.has(a.name)));
  if (state.profile && (state.profile.demo || (antigo && JSON.stringify(state.profile.answers) === JSON.stringify(DEMO_PROFILE)))) state.profile = null;
  state.demo = false;
  return { tx: n.tx - state.tx.length, assets: n.assets - state.assets.length };
}

/* ---------- Indicadores ---------- */
export const months = s => [...new Set(s.tx.map(t => t.date.slice(0, 7)))].sort();
export function summary(state, ym) {
  const r = { income: 0, spend: 0, invested: 0, byCenter: {}, count: 0, review: 0 };
  for (const t of state.tx) {
    if (ym && !t.date.startsWith(ym)) continue;
    r.count++; if (t.review) r.review++;
    if (t.cat === RECEITA) r.income += t.amount;
    else if (t.cat === INVEST) r.invested -= t.amount;
    else if (t.cat !== TRANSF) { r.spend -= t.amount; r.byCenter[t.cat] = (r.byCenter[t.cat] || 0) - t.amount; }
  }
  r.surplus = r.income - r.spend; return r;
}
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
/** Mês típico: mediana dos últimos 6 meses fechados (usa o mês corrente só se for o único). */
/** Mês atual no fuso do aparelho (horário de Brasília para quem está no Brasil), não no de Greenwich. */
export const mesLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 7);
export function typical(state, today = mesLocal()) {
  const all = months(state), closed = all.filter(m => m < today), use = (closed.length ? closed : all).slice(-6), s = use.map(m => summary(state, m));
  return { months: use.length, from: use[0], to: use.at(-1), income: median(s.map(x => x.income)), spend: median(s.map(x => x.spend)), surplus: median(s.map(x => x.surplus)) };
}
/** Fatura paga sem os lançamentos do cartão: o gasto ficaria invisível. */
export function missingCard(state, ym) {
  const cards = new Set(state.accounts.filter(a => a.type === 'cartao').map(a => a.name)), tx = state.tx.filter(t => t.date.startsWith(ym));
  const paid = tx.filter(t => t.cat === TRANSF && t.amount < 0 && /fatura|cartao/.test(plain(t.desc)) && !cards.has(t.account)).reduce((s, t) => s - t.amount, 0);
  return paid && !state.tx.some(t => cards.has(t.account)) ? paid : 0;
}
