// Leitor mínimo de XLSX (ZIP + XML), sem dependências. Lê texto e números; ignora fórmulas, macros e formatação.
const LIMIT = 60 * 1024 * 1024;
const fail = () => { throw new Error('Não foi possível ler a planilha. Baixe o arquivo de novo e tente outra vez.'); };
const ent = s => s.replace(/&(amp|lt|gt|quot|apos|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1))));
const attr = (s, n) => { const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(s); return m ? ent(m[1]) : ''; };

async function inflate(data, budget) {
  const rd = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if ((budget.left -= value.length) < 0) { rd.cancel(); throw new Error('A planilha é grande demais.'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function unzip(b, want) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) fail();
  const files = {}, budget = { left: LIMIT }; let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i--;) {
    if (v.getUint32(p, true) !== 0x02014b50) fail();
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!want.test(name)) continue;
    const at = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = b.subarray(at, at + size);
    files[name] = new TextDecoder().decode(method === 0 ? data : method === 8 ? await inflate(data, budget) : fail());
  }
  return files;
}
const texts = s => s.split(/<(?:\w+:)?t(?=[\s>])/).slice(1).map(x => ent(x.slice(x.indexOf('>') + 1).split('</')[0])).join('');
const colIndex = ref => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0) - 64; if (k < 1 || k > 26) break; n = n * 26 + k; } return n - 1; };

export async function readXlsx(bytes) {
  let f; try { f = await unzip(bytes, /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/); } catch (e) { if (/grande demais/.test(e.message)) throw e; fail(); }
  if (!f['xl/workbook.xml']) fail();
  const shared = (f['xl/sharedStrings.xml'] || '').split(/<(?:\w+:)?si(?=[\s>])/).slice(1).map(texts);
  const rels = {}; for (const m of (f['xl/_rels/workbook.xml.rels'] || '').matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  const out = [];
  for (const m of f['xl/workbook.xml'].matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const xml = f[rels[attr(m[1], 'r:id')]]; if (!xml) continue;
    const rows = [];
    for (const r of xml.split(/<(?:\w+:)?row(?=[\s>])/).slice(1)) {
      const row = []; let auto = 0;
      for (const c of r.split(/<(?:\w+:)?c(?=[\s>])/).slice(1)) {
        const a = c.slice(0, c.indexOf('>')), t = attr(a, 't'), i = attr(a, 'r') ? colIndex(attr(a, 'r')) : auto; auto = i + 1;
        if (i < 0 || i > 500) continue;
        const raw = /<(?:\w+:)?v[^>]*>([^<]*)</.exec(c)?.[1];
        row[i] = t === 'inlineStr' ? texts(c) : raw === undefined ? '' : t === 's' ? shared[+raw] ?? '' : t === 'str' ? ent(raw) : t === 'b' || t === 'e' ? raw : Number(raw);
      }
      rows.push(Array.from(row, x => x ?? '')); if (rows.length > 20000) throw new Error('A planilha é grande demais.');
    }
    out.push({ name: attr(m[1], 'name'), rows });
  }
  return out;
}
