import { readXlsx } from './xlsx.js';
export const MAX_BYTES = 10 * 1024 * 1024, MAX_ROWS = 20000;
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  // Os bancos costumam declarar a codificação errada; o conteúdo decide.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** Valor em centavos inteiros, ou null. `dot`: ponto é sempre decimal (OFX). */
export function parseMoney(v, dot = false) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v ?? '').replace(/R\$|\s|\u00a0/gi, '').replace(/[−–]/g, '-');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/[DC]$/i.test(s)) { neg ||= /D$/i.test(s); s = s.slice(0, -1); }
  if (/^[+-]|-$/.test(s)) { neg ||= s.includes('-'); s = s.replace(/^[+-]|-$/g, ''); }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  let d = Math.max(c, p);
  if (c < 0 && p >= 0 && !dot && (s.indexOf('.') !== p || s.length - p === 4)) d = -1; // 1.234 e 1.234.567 são milhares
  if (p < 0 && c >= 0 && s.indexOf(',') !== c) d = -1;
  const n = Number(d < 0 ? s.replace(/[.,]/g, '') : s.slice(0, d).replace(/[.,]/g, '') + '.' + s.slice(d + 1));
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) || 0 : null;
}

export function parseDate(v) {
  let y, m, d, r;
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  if ((r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [, y, m, d] = r;
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(s))) { [, d, m, y] = r; if (y.length === 2) y = '20' + y; }
  else if ((r = /^(\d{4})(\d{2})(\d{2})/.exec(s))) [, y, m, d] = r;
  else return '';
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, t = new Date(iso + 'T00:00:00Z');
  return !isNaN(t) && t.toISOString().slice(0, 10) === iso && +y > 1990 ? iso : '';
}

const unesc = s => s.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,6});/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[e] ?? String.fromCodePoint(Math.min(+e.slice(1), 0x10ffff)));
const tag = (s, name) => { const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(s); return m ? unesc(m[1]).trim() : ''; };
const isBalanceLine = d => /^saldo\b/.test(plain(d));

/** Um arquivo OFX pode trazer várias contas: devolve uma entrada por conta. */
export function parseOFX(text) {
  text = text.replace(/\0/g, '');
  const org = tag(text, 'ORG');
  const starts = [...text.matchAll(/<(CC)?STMTRS>/gi)];
  if (!starts.length) throw new Error('Este OFX não contém extrato de conta nem de cartão.');
  return starts.map((m, i) => {
    const part = text.slice(m.index, starts[i + 1]?.index), card = !!m[1], acct = tag(part, 'ACCTID');
    let bad = 0; const tx = [];
    for (const raw of part.split(/<STMTTRN>/i).slice(1)) {
      const chunk = raw.split(/<\/(?:STMTTRN|BANKTRANLIST)>|<LEDGERBAL>/i)[0];
      const name = tag(chunk, 'NAME'), memo = tag(chunk, 'MEMO');
      const desc = !name || memo.includes(name) ? memo : !memo || name.includes(memo) ? name : `${name} ${memo}`;
      if (isBalanceLine(desc)) continue;
      const date = parseDate(tag(chunk, 'DTPOSTED')), amount = parseMoney(tag(chunk, 'TRNAMT'), true);
      if (!date || amount === null) { bad++; continue; }
      if (amount) tx.push({ date, amount, desc: desc || 'Sem descrição', fitid: tag(chunk, 'FITID') });
    }
    const led = /<LEDGERBAL>([\s\S]{0,400})/i.exec(part)?.[1] ?? '';
    const balance = card ? null : parseMoney(tag(led, 'BALAMT'), true);
    return { kind: 'extrato', format: 'OFX', ext: `ofx:${tag(part, 'BANKID')}:${acct}`, account: `${card ? 'Cartão' : 'Conta'} ${org || tag(part, 'BANKID') || 'bancária'}${acct ? ' ' + acct.slice(-4) : ''}`.slice(0, 60), type: card ? 'cartao' : 'conta', tx, bad, balance, balanceDate: balance === null ? '' : parseDate(tag(led, 'DTASOF')) };
  });
}

export function parseCSV(text) {
  text = text.replace(/^\ufeff/, '');
  const head = text.split(/\r?\n/, 25).join('\n').replace(/"[^"]*"/g, '');
  const sep = [';', '\t', ','].map(c => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; if (rows.length > MAX_ROWS) throw new Error(`O arquivo passa de ${MAX_ROWS.toLocaleString('pt-BR')} linhas. Exporte um período menor.`); }
    else if (c !== '\r') cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

const COLS = {
  date: /^(data|date|data (do )?lancamento|data (da )?(compra|transacao|movimentacao|mov)|dt\.?.*)$/,
  desc: /^(descricao|historico|title|lancamento|estabelecimento|detalhes?|memo|description|titulo)$/,
  amount: /^(valor|amount|valor \(r\$\)|valor \(em r\$\)|value|quantia)$/,
  credit: /^(credito|entradas?|credito \(r\$\))$/, debit: /^(debito|saidas?|debito \(r\$\))$/,
  balance: /^(saldo|balance|saldo \(r\$\))$/, id: /^(identificador|id|id da transacao)$/,
};
export function guessColumns(rows) {
  for (let r = 0; r < Math.min(30, rows.length); r++) {
    const h = rows[r].map(plain), m = { header: r, desc: [] };
    h.forEach((c, i) => { for (const k in COLS) if (COLS[k].test(c)) { if (k === 'desc') m.desc.push(i); else if (m[k] === undefined) m[k] = i; break; } });
    if (m.date !== undefined && (m.amount !== undefined || m.credit !== undefined || m.debit !== undefined)) {
      const nuCard = h.join() === 'date,title,amount', nuConta = h.join() === 'data,valor,identificador,descricao', inter = h.includes('data lancamento') && h.includes('historico'), interCard = h.includes('lancamento') && h.includes('categoria') && h.includes('tipo');
      return { ...m, invert: nuCard || interCard, type: nuCard || interCard ? 'cartao' : 'conta', account: nuCard ? 'Cartão Nubank' : nuConta ? 'Conta Nubank' : interCard ? 'Cartão Inter' : inter ? 'Conta Inter' : '' };
    }
  }
  return null;
}
export function csvToStatement(rows, m) {
  const tx = [], bal = []; let bad = 0;
  for (const r of rows.slice(m.header + 1)) {
    const date = parseDate(r[m.date]), desc = [...new Set(m.desc.map(i => r[i]).filter(Boolean))].join(' ');
    if (isBalanceLine(desc)) continue;
    let amount = m.amount !== undefined ? parseMoney(r[m.amount]) : null;
    if (m.amount === undefined) { const c = parseMoney(r[m.credit]), d = parseMoney(r[m.debit]); if (c !== null || d !== null) amount = Math.abs(c ?? 0) - Math.abs(d ?? 0); }
    if (!date || amount === null) { bad++; continue; }
    if (m.invert) amount = -amount;
    if (!amount) continue;
    tx.push({ date, amount, desc: (desc || 'Sem descrição').slice(0, 300), fitid: m.id !== undefined ? r[m.id] || '' : '' });
    bal.push(m.balance !== undefined ? parseMoney(r[m.balance]) : null);
  }
  let runningOk = null, balance = null, balanceDate = '';
  if (tx.length && bal.every(b => b !== null)) {
    const asc = tx.every((t, i) => !i || bal[i] === bal[i - 1] + t.amount), desc = tx.every((t, i) => i === tx.length - 1 || bal[i] === bal[i + 1] + t.amount);
    runningOk = asc || desc;
    const last = asc ? tx.length - 1 : desc ? 0 : -1;
    if (last >= 0) { balance = bal[last]; balanceDate = tx[last].date; }
  }
  return { kind: 'extrato', format: 'CSV', ext: '', account: m.account || '', type: m.type || 'conta', tx, bad, balance, balanceDate, runningOk };
}

const indexer = s => { s = plain(s); return /ipca|igp/.test(s) ? 'ipca' : /pre/.test(s) ? 'prefixado' : /\bdi\b|cdi|selic|pos/.test(s) ? 'posfixado' : ''; };
export const classFromName = s => { const p = plain(s); return Object.entries({ posfixado: /pos.?fix|selic|cdi/, prefixado: /pre.?fix/, ipca: /ipca|renda\+|educa\+/, fii: /imobili|\bfiis?\b/, acoes: /^aco(es|ao)/, etf: /\betfs?\b/, exterior: /exterior|bdr|internacional/, cripto: /cripto|bitcoin/, fundos: /fundo/ }).find(([, r]) => r.test(p))?.[0] || 'outros'; };

export function parseB3(sheets) {
  const out = new Map(); let known = 0, noValue = 0;
  for (const { name, rows } of sheets) {
    const sh = plain(name);
    const cls = /^acoes/.test(sh) ? 'acoes' : /^bdr/.test(sh) ? 'exterior' : /^etf/.test(sh) ? 'etf' : /^fundo/.test(sh) ? 'fii' : /renda fixa/.test(sh) ? 'rf' : /tesouro/.test(sh) ? 'td' : null;
    if (!cls) continue;
    const hi = rows.findIndex((r, i) => i < 30 && r.some(c => plain(c) === 'produto')); if (hi < 0) continue;
    known++;
    const h = rows[hi].map(plain), col = n => h.findIndex(c => c === n), val = [/valor atualizado.*curva/, /valor atualizado.*fechamento/, /valor atualizado.*mtm/, /^valor atualizado$/].map(r => h.findIndex(c => r.test(c))).filter(i => i >= 0);
    const c = { p: col('produto'), inst: col('instituicao'), em: col('emissor'), ix: col('indexador'), iss: col('data de emissao'), mat: col('vencimento'), code: h.findIndex(x => x === 'codigo de negociacao' || x === 'codigo' || x === 'codigo isin') };
    for (const r of rows.slice(hi + 1)) {
      const name = String(r[c.p] ?? '').trim(); if (!name || plain(name) === 'total') continue;
      const value = val.map(i => parseMoney(r[i])).find(v => v > 0);
      if (!value) { noValue++; continue; }
      const k = cls === 'rf' ? indexer(r[c.ix]) || 'outros' : cls === 'td' ? classFromName(name) : cls;
      const inst = String(r[c.inst] ?? '').trim(), key = [r[c.code] || name, inst].join('|'), prev = out.get(key);
      if (prev) { prev.value += value; continue; }
      out.set(key, { name, cls: k, inst, issuer: cls === 'td' ? 'Tesouro Nacional' : String(r[c.em] ?? '').trim(), value, issue: parseDate(r[c.iss]), maturity: parseDate(r[c.mat]), liquid: /tesouro selic/i.test(name), source: 'b3' });
    }
  }
  if (!known) throw new Error('Não encontrei as abas do relatório de Posição da B3 nesta planilha.');
  return { kind: 'carteira', format: 'Posição B3', assets: [...out.values()], noValue };
}

export function parsePortfolioCsv(rows) {
  const h = rows[0].map(plain), col = n => h.findIndex(c => c.startsWith(n));
  const c = { cls: col('classe'), name: col('nome'), inst: col('instituicao'), em: col('emissor'), v: col('valor'), iss: col('emissao'), mat: col('vencimento'), liq: col('liquidez') };
  const assets = [], g = (r, i) => i < 0 ? '' : r[i] ?? ''; let noValue = 0;
  for (const r of rows.slice(1)) {
    const value = parseMoney(g(r, c.v)), name = g(r, c.name); if (!name || !(value > 0)) { noValue++; continue; }
    assets.push({ name, cls: classFromName(g(r, c.cls)), inst: g(r, c.inst), issuer: g(r, c.em), value, issue: parseDate(g(r, c.iss)), maturity: parseDate(g(r, c.mat)), liquid: /^(s|sim|diaria|imediata)/.test(plain(g(r, c.liq))), source: 'manual' });
  }
  return { kind: 'carteira', format: 'Planilha modelo', assets, noValue };
}

/** Identifica o arquivo pelo conteúdo. Devolve uma lista de resultados a revisar. */
export async function readFile(name, bytes) {
  if (!bytes.length) throw new Error('O arquivo está vazio.');
  if (bytes.length > MAX_BYTES) throw new Error('O arquivo passa de 10 MB. Exporte um período menor.');
  const sig = String.fromCharCode(...bytes.subarray(0, 4));
  if (sig === '%PDF') throw new Error('PDF ainda não é aceito. No banco, exporte o extrato em OFX ou CSV.');
  if (sig.startsWith('PK')) return [parseB3(await readXlsx(bytes))];
  if (sig === '\xd0\xcf\x11\xe0') throw new Error('Planilha no formato antigo (.xls). Abra e salve como .xlsx ou .csv.');
  const text = decodeText(bytes);
  if (/<OFX>/i.test(text)) return parseOFX(text);
  const rows = parseCSV(text);
  if (rows.length < 2 || rows.every(r => r.length < 2)) throw new Error('Não reconheci o arquivo. Use OFX, CSV ou a planilha Posição da B3.');
  const h = rows[0].map(plain);
  if (h.some(c => c.startsWith('classe')) && h.some(c => c.startsWith('valor'))) return [parsePortfolioCsv(rows)];
  const m = guessColumns(rows);
  return m && m.desc.length ? [csvToStatement(rows, m)] : [{ kind: 'mapear', rows, guess: m }];
}
