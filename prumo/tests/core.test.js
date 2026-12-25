import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as P from '../js/parsers.js'; import * as F from '../js/finance.js'; import * as R from '../js/profile.js'; import * as C from '../js/crypto.js';
import { emptyState, normalizeState } from '../js/state.js'; import { Session } from '../js/session.js'; import { Conflict } from '../js/backend.js';
const file = n => new Uint8Array(readFileSync(new URL('../exemplos/' + n, import.meta.url))), bytes = s => new TextEncoder().encode(s);
const load = (s, st, account = st.account) => { st = { ...st, account }; const rows = F.markDuplicates(s, account, st.tx).filter(t => !t.dup).map(t => ({ ...t, ...F.classify(t.desc, t.amount, s.rules) })); F.commitStatement(s, st, rows, 'x'); return rows.length; };

test('valores em formatos brasileiros e do OFX', () => {
  for (const [v, e] of [['-1.234,56', -123456], ['R$ 1.234,56', 123456], ['1.234', 123400], ['1,234.56', 123456], ['(10,00)', -1000], ['10,00 D', -1000], ['- R$ 5,5', -550], ['0,00', 0], ['', null], ['abc', null], ['-', null], [19.9, 1990]]) assert.equal(P.parseMoney(v), e, String(v));
  assert.equal(P.parseMoney('-1.234', true), -123); assert.equal(P.parseMoney('-65,00', true), -6500);
});
test('datas válidas e inválidas', () => { assert.equal(P.parseDate('05/03/2026'), '2026-03-05'); assert.equal(P.parseDate('20261130100000[-3:BRT]'), '2026-11-30'); assert.equal(P.parseDate('31/02/2026'), ''); assert.equal(P.parseDate(46091), '2026-03-10'); });

test('OFX sem fechamento e em windows-1252: total confere e reimportação não duplica', async () => {
  const [st] = await P.readFile('e.ofx', file('extrato-exemplo.ofx')), s = emptyState();
  assert.equal(st.tx.length, 60); assert.ok(st.tx.some(t => t.desc === 'MARCENARIA AÇÃO')); assert.equal(st.balance, 420000 + st.tx.reduce((a, t) => a + t.amount, 0));
  assert.equal(load(s, st), 60); assert.equal(load(s, st), 0);
  const all = F.summary(s, ''); assert.equal(Object.values(all.byCenter).reduce((a, b) => a + b, 0), all.spend); assert.equal(all.income, 685000 * 3); assert.equal(all.invested, 270000);
});
test('compras iguais no mesmo dia contam por ocorrência; FITID repetido não apaga lançamentos', () => {
  const s = emptyState(), c = { date: '2026-11-01', amount: -500, desc: 'CAFE', fitid: 'X' }, st = tx => ({ account: 'A', type: 'conta', ext: '', tx });
  assert.equal(load(s, st([c])), 1); assert.equal(load(s, st([c, c, { ...c, desc: 'PAO', amount: -700 }])), 2); assert.equal(load(s, st([c, c])), 0);
});
test('linhas de saldo do BB são ignoradas e várias contas são separadas', () => {
  const t = (n, v) => `<STMTTRN><DTPOSTED>20261101<TRNAMT>${v}<MEMO>${n}</STMTTRN>`;
  const r = P.parseOFX(`<OFX><STMTRS><ACCTID>1111${t('Saldo Anterior', '10,00')}${t('PIX', '-3,50')}</STMTRS><CCSTMTRS><ACCTID>2222${t('LOJA', '-8.00')}</CCSTMTRS></OFX>`);
  assert.equal(r.length, 2); assert.equal(r[0].tx.length, 1); assert.equal(r[0].tx[0].amount, -350); assert.equal(r[1].type, 'cartao');
});
test('CSV Nubank cartão inverte o sinal; CSV Inter tem preâmbulo e confere saldo corrido', async () => {
  const [n] = await P.readFile('n.csv', file('cartao-nubank-exemplo.csv')); assert.equal(n.tx[0].amount, -2390); assert.equal(n.type, 'cartao'); assert.equal(F.classify(n.tx[3].desc, n.tx[3].amount).cat, '_transf');
  const inter = v => P.readFile('i.csv', bytes(`Extrato Conta Corrente\nConta;123\n\nData Lançamento;Histórico;Descrição;Valor;Saldo\n03/11/2026;Pix enviado;Joao;-50,00;${v}\n02/11/2026;Compra;Padaria;-1.010,00;1.000,00\n`));
  const [i] = await inter('950,00'); assert.equal(i.tx[0].desc, 'Pix enviado Joao'); assert.equal(i.runningOk, true); assert.equal(i.balance, 95000); assert.equal((await inter('900,00'))[0].runningOk, false);
});
test('CSV desconhecido pede mapeamento e arquivos inválidos são recusados', async () => {
  assert.equal((await P.readFile('x.csv', bytes('quando;o que;quanto\n01/01/2026;a;1,00')))[0].kind, 'mapear');
  await assert.rejects(P.readFile('x.pdf', bytes('%PDF-1.7')), /PDF/); await assert.rejects(P.readFile('x', bytes('oi')), /Não reconheci/); await assert.rejects(P.readFile('x.xlsx', bytes('PK\x03\x04lixo')), /planilha/); await assert.rejects(P.readFile('x', new Uint8Array()), /vazio/);
});
test('Posição B3 em XLSX: classes, soma por ativo e valores', async () => {
  const [p] = await P.readFile('b3.xlsx', file('posicao-b3-exemplo.xlsx')), by = Object.fromEntries(p.assets.map(a => [a.name, a]));
  assert.equal(p.assets.length, 6); assert.equal(by['EXEM3 - EMPRESA EXEMPLO S.A.'].value, 637500); assert.equal(by['CDB - BANCO EXEMPLO S.A.'].cls, 'posfixado'); assert.equal(by['LCA - BANCO MODELO S.A.'].issue, '2026-05-15'); assert.equal(by['Tesouro IPCA+ 2035'].cls, 'ipca'); assert.equal(by['Tesouro Selic 2029'].liquid, true);
});
test('correção de categoria vira regra para a próxima importação, sem inverter entradas', () => {
  const s = emptyState(), st = { account: 'A', type: 'conta', ext: '', tx: [{ date: '2026-10-02', amount: -6500, desc: 'PIX ENVIADO MARCENARIA SOUZA 02/10', fitid: '' }, { date: '2026-10-09', amount: -100, desc: 'PIX ENVIADO MARCENARIA SOUZA 09/10', fitid: '' }] };
  load(s, st); assert.equal(s.tx[0].review, true); assert.equal(F.recategorize(s, s.tx[0].id, 'moradia'), 1);
  assert.equal(F.classify('PIX ENVIADO MARCENARIA SOUZA 05/11', -9900, s.rules).cat, 'moradia'); assert.equal(F.classify('PIX RECEBIDO MARCENARIA SOUZA', 9900, s.rules).cat, '_receita');
});
test('termos parecidos não se confundem', () => { for (const [d, c] of [['IMPOSTO DE RENDA DARF', 'impostos'], ['POSTO AVENIDA', 'transporte'], ['PAGAMENTO DE FATURA', '_transf'], ['MERCADO LIVRE', 'outros'], ['SUPERMERCADO X', 'alimentacao'], ['APLICACAO CDB', '_invest'], ['PAG BOLETO TIM SA', 'moradia']]) assert.equal(F.classify(d, -100).cat, c, d); });
test('conferência de saldo entre importações', () => {
  const s = emptyState(); s.imports.push({ account: 'A', balance: 10000, balanceDate: '2026-10-31' }); const rows = [{ date: '2026-11-02', amount: -2500 }, { date: '2026-10-30', amount: -9 }];
  assert.equal(F.checkBalance(s, 'A', rows, 7500, '2026-11-30').diff, 0); assert.equal(F.checkBalance(s, 'A', rows, 7000, '2026-11-30').diff, -500); assert.equal(F.checkBalance(s, 'B', rows, 1, '2026-11-30'), null);
});
test('perfil: extremos, travas e questionário incompleto', () => {
  const all = v => Object.fromEntries(R.QUESTIONS.map(q => [q.id, v]));
  assert.equal(R.evaluate(all(0)).id, 'conservador'); assert.equal(R.evaluate(all(3)).id, 'arrojado'); assert.equal(R.evaluate({ ...all(3), prazo: 0 }).id, 'conservador'); assert.equal(R.evaluate({ ...all(3), reserva: 0 }).id, 'moderado'); assert.equal(R.evaluate({ prazo: 1 }), null);
  const p = R.portfolio([{ name: 'CDB X', issuer: 'Banco X', cls: 'posfixado', value: 20000000 }, { name: 'LCI X', issuer: 'BANCO X', cls: 'posfixado', value: 6000000 }]); assert.ok(p.issuers[0].fgc > R.FGC_LIMIT); assert.equal(p.risk, 0.75);
  assert.match(R.taxNote({ name: 'LCI X', issue: '2027-01-01' }), /5%/); assert.match(R.taxNote({ name: 'LCI X', issue: '2026-12-31' }), /Isento/); assert.match(R.taxNote({ name: 'LCI X', issue: '' }), /confirmar/);
});
test('estado restaurado é saneado', () => { const s = normalizeState({ tx: [{ date: 'x', amount: 1 }, { date: '2026-01-01', amount: 1.5 }, { date: '2026-01-01', amount: 5, cat: '__proto__', desc: {} }], assets: 'x', centers: [{ id: '_receita', name: 'x' }] }); assert.equal(s.tx.length, 1); assert.equal(s.tx[0].cat, 'outros'); assert.equal(s.centers.length, 9); });

/* ---------- Cofre ---------- */
class Mem { remote = true; users = {}; async signUp(e, a) { e = e.toLowerCase(); this.users[e] = a; this.uid = 'u:' + e; return { session: true }; } async signIn(e, a) { e = e.toLowerCase(); if (this.users[e] !== a) throw new Error('E-mail ou senha incorretos.'); this.uid = 'u:' + e; } async load() { return structuredClone(this.rec) ?? null; } async create(p) { this.rec = { payload: p, rev: 1 }; return 1; } async save(p, r) { if (this.rec.rev !== r) throw new Conflict(); this.rec = { payload: structuredClone(p), rev: r + 1 }; return r + 1; } async changeAuth(a) { if (this.failAuth) throw new Error('rede'); this.users[this.uid.slice(2)] = a; } async signOut() {} }
const PW = 'frase longa de teste', E = 'a@b.co';
test('cofre: nada legível no servidor, senha errada falha, troca e recuperação preservam os dados', async () => {
  const b = new Mem(), s = new Session(b), { recoveryKey } = await s.signUp(E, PW); s.state.rules.push({ key: 'segredo farmacia', dir: 'out', cat: 'saude' }); await s.save();
  assert.ok(!JSON.stringify(b.rec).includes('segredo')); assert.notEqual(b.users[E], PW);
  await assert.rejects(new Session(b).signIn(E, 'outra senha qualquer'), /incorretos/);
  await assert.rejects(s.changePassword('errada errada', 'nova frase de teste'), /não confere/); await s.changePassword(PW, 'nova frase de teste'); assert.equal(b.rec.payload.pwdPrev, undefined);
  const s2 = new Session(b); await s2.signIn(E.toUpperCase(), 'nova frase de teste'); assert.equal(s2.state.rules[0].key, 'segredo farmacia');
  const s3 = new Session(b); b.uid = 'u:' + E; await assert.rejects(s3.recover(E, '0'.repeat(32), 'terceira frase longa'), /incorreta/); await s3.recover(E, recoveryKey.toLowerCase(), 'terceira frase longa'); assert.equal(s3.state.rules.length, 1);
  const s4 = new Session(b); await s4.signIn(E, 'terceira frase longa');
  await s4.lock(); assert.equal(s4.state, null);
});
test('troca de senha interrompida não tranca o cofre; gravação concorrente não sobrescreve', async () => {
  const b = new Mem(), s = new Session(b); await s.signUp(E, PW); b.failAuth = true; await assert.rejects(s.changePassword(PW, 'nova frase de teste')); b.failAuth = false;
  const x = new Session(b), y = new Session(b); await x.signIn(E, PW); await y.signIn(E, PW);
  x.state.rules.push({ key: 'primeiro', dir: 'out', cat: 'lazer' }); await x.save(); let c = 0; y.onConflict = () => c++; y.state.rules.push({ key: 'segundo', dir: 'out', cat: 'lazer' }); await y.save();
  assert.equal(c, 1); assert.deepEqual(y.state.rules.map(r => r.key), ['primeiro']);
});
test('cofre adulterado ou trocado entre contas não abre', async () => { const k = await C.deriveFromPassword(E, PW), { env } = await C.createEnvelope('u1', k.kek, C.newRecoveryKey()); await assert.rejects(C.unlockWithPassword(env, 'u2', k.kek)); });

test('nomes com "das" não viram imposto; o DAS do MEI continua em impostos', () => {
  for (const [d, c] of [['PADARIA DAS FLORES', 'alimentacao'], ['CASA DAS CARNES', 'outros'], ['RESTAURANTE DAS MINAS', 'alimentacao'], ['DAS MEI 11/2026', 'impostos'], ['PAGAMENTO DAS', 'impostos'], ['PGMEI 052026', 'impostos'], ['DAS SIMPLES NACIONAL', 'impostos']]) assert.equal(F.classify(d, -100).cat, c, d);
});
test('remover o exemplo apaga só os dados fictícios', async () => {
  const s = emptyState(), antes = { imports: 0, assets: 0, accounts: 0, perfil: true }, [ex] = await P.readFile('e.ofx', file('extrato-exemplo.ofx'));
  load(s, ex); s.profile = { answers: { ...F.DEMO_PROFILE }, date: '2026-12-01' }; s.assets.push({ id: 'd', name: 'CDB EX', cls: 'posfixado', value: 100, source: 'b3', refDate: F.DEMO_REF }); F.markDemo(s, antes);
  load(s, { account: 'Minha conta', type: 'conta', ext: '', tx: [{ date: '2026-12-02', amount: -4500, desc: 'PADARIA REAL', fitid: '' }] }); s.assets.push({ id: 'r', name: 'LCI REAL', cls: 'posfixado', value: 500, source: 'manual' });
  const n = normalizeState(JSON.parse(JSON.stringify(s))); assert.equal(n.demo, true); assert.equal(n.tx.filter(t => t.demo).length, 60);
  const r = F.removeDemo(n); assert.deepEqual(r, { tx: 60, assets: 1 }); assert.equal(n.tx.length, 1); assert.equal(n.tx[0].desc, 'PADARIA REAL'); assert.deepEqual(n.assets.map(a => a.name), ['LCI REAL']); assert.equal(n.profile, null); assert.equal(n.demo, false); assert.deepEqual(n.accounts.map(a => a.name), ['Minha conta']);
});
test('remover o exemplo em cofre antigo, sem marcação, também preserva os dados reais', () => {
  const s = emptyState(); s.demo = true;
  s.imports.push({ id: 'i1', file: 'extrato-exemplo.ofx', account: 'Conta X', kind: 'extrato' }, { id: 'i2', file: 'posicao-b3-exemplo.xlsx', account: '', kind: 'carteira' }, { id: 'i3', file: 'meu-extrato.ofx', account: 'Minha', kind: 'extrato' });
  s.tx.push({ id: 'a', date: '2026-11-01', amount: -1, importId: 'i1', account: 'Conta X' }, { id: 'b', date: '2026-12-01', amount: -2, importId: 'i3', account: 'Minha' });
  s.assets.push({ name: 'CDB EX', source: 'b3', refDate: F.DEMO_REF, value: 1 }, { name: 'LCI REAL', source: 'manual', value: 1 }); s.profile = { answers: { ...F.DEMO_PROFILE } };
  F.removeDemo(s); assert.deepEqual(s.tx.map(t => t.id), ['b']); assert.deepEqual(s.assets.map(a => a.name), ['LCI REAL']); assert.deepEqual(s.imports.map(i => i.id), ['i3']); assert.equal(s.profile, null);
});

test('cópia de segurança cifrada: abre com a senha certa, recusa a errada e não expõe os dados', async () => {
  const s = emptyState(); s.tx.push({ id: 'a', date: '2026-12-01', desc: 'PADARIA SECRETA', amount: -100, cat: 'alimentacao' });
  const b = await C.sealBackup(PW, s), txt = JSON.stringify(b); assert.ok(!txt.includes('SECRETA')); assert.equal(b.app, 'prumo');
  assert.equal(normalizeState(await C.openBackup(PW, JSON.parse(txt))).tx[0].desc, 'PADARIA SECRETA');
  await assert.rejects(C.openBackup('outra senha qualquer', b), /incorreta/); await assert.rejects(C.openBackup(PW, { app: 'prumo', state: {} }), /não é uma cópia cifrada/);
});
test('falha de gravação fica marcada e a fila continua depois de erro no conflito', async () => {
  const b = new Mem(), s = new Session(b); await s.signUp(E, PW); const save = b.save.bind(b);
  b.save = async () => { throw new Error('sem rede'); }; let st = []; s.onStatus = k => st.push(k); await s.save(); assert.equal(s.dirty, true); assert.equal(s.unsaved, true); assert.equal(st.at(-1), 'erro');
  b.save = async () => { throw new Conflict(); }; const load = b.load.bind(b); b.load = async () => { throw new Error('sem rede'); }; await s.save(); assert.equal(s.dirty, true);
  b.save = save; b.load = load; await s.save(); assert.equal(s.dirty, false); assert.equal(s.unsaved, false); assert.equal(st.at(-1), 'salvo');
});
test('mês atual pelo fuso do aparelho', () => { assert.match(F.mesLocal(), /^\d{4}-\d{2}$/); });

/* ---------- Finanças compartilhadas ---------- */
// Servidor simulado com as mesmas regras do schema.sql: só membros leem e gravam o cofre do grupo; convite vale uma vez.
class Nuvem {
  users = {}; vaults = {}; groups = {}; invites = {};
  conta(email) { const n = this, b = { remote: true, shared: true, uid: null,
    async signUp(e, a) { n.users[e] = a; b.uid = 'u:' + e; return { session: true }; }, async signIn(e, a) { if (n.users[e] !== a) throw new Error('E-mail ou senha incorretos.'); b.uid = 'u:' + e; },
    async load() { return structuredClone(n.vaults[b.uid]) ?? null; }, async create(p) { n.vaults[b.uid] = { payload: structuredClone(p), rev: 1 }; return 1; },
    async save(p, r) { if (n.vaults[b.uid].rev !== r) throw new Conflict(); n.vaults[b.uid] = { payload: structuredClone(p), rev: r + 1 }; return r + 1; }, async changeAuth() {}, async signOut() {},
    async createGroup(id, p) { n.groups[id] = { members: { [b.uid]: 'dono' }, vault: { payload: structuredClone(p), rev: 1 } }; },
    async loadGroup(id) { const g = n.groups[id]; return g?.members[b.uid] ? structuredClone(g.vault) : null; },
    async saveGroup(id, p, r) { const g = n.groups[id]; if (!g?.members[b.uid]) throw new Error('Você não tem mais acesso a este grupo.'); if (g.vault.rev !== r) throw new Conflict(); g.vault = { payload: structuredClone(p), rev: r + 1 }; return r + 1; },
    async createInvite(id, hash, sealed) { if (!n.groups[id]?.members[b.uid]) throw new Error('rls'); n.invites[hash] = { id, sealed: structuredClone(sealed) }; },
    async acceptInvite(hash) { const i = n.invites[hash]; if (!i) throw new Error('Convite inválido, já usado ou vencido. Peça outro.'); delete n.invites[hash]; n.groups[i.id].members[b.uid] = 'membro'; return { group_id: i.id, sealed: i.sealed }; },
    async groupPeople(id) { return Object.entries(n.groups[id].members).map(([u, role]) => ({ user_id: u, email: u.slice(2), role, me: u === b.uid })); },
    async leaveGroup(id) { delete n.groups[id].members[b.uid]; }, async removeMember(id, u) { delete n.groups[id].members[u]; } }; return b; }
}
test('grupo compartilhado: convite de uso único, os dois membros veem os mesmos dados e o servidor não lê nada', async () => {
  const n = new Nuvem(), ana = new Session(n.conta()), bia = new Session(n.conta());
  await ana.signUp('ana@x.co', PW); await bia.signUp('bia@x.co', PW);
  ana.state.tx.push({ id: 'p', date: '2026-12-01', desc: 'SO DA ANA', amount: -100, cat: 'outros' }); await ana.save();
  const gid = await ana.createGroup('Casa'); await ana.switchTo(gid); assert.equal(ana.state.tx.length, 0);
  ana.state.tx.push({ id: 'c', date: '2026-12-02', desc: 'MERCADO DA CASA', amount: -5000, cat: 'alimentacao' }); await ana.save();
  const code = await ana.invite(gid); await assert.rejects(bia.acceptInvite(code.replace(/^./, c => c === 'A' ? 'B' : 'A')), /Convite inválido/);
  assert.equal(await bia.acceptInvite(code.toLowerCase()), gid); await assert.rejects(new Session(n.conta()).acceptInvite(code), /já usado/);
  await bia.switchTo(gid); assert.equal(bia.state.tx[0].desc, 'MERCADO DA CASA'); assert.deepEqual(bia.groups.map(g => g.name), ['Casa']);
  bia.state.tx.push({ id: 'd', date: '2026-12-03', desc: 'LUZ', amount: -9000, cat: 'moradia' }); await bia.save();
  const ana2 = new Session(n.conta()); await ana2.signIn('ana@x.co', PW); assert.equal(ana2.state.tx[0].desc, 'SO DA ANA'); await ana2.switchTo(gid); assert.deepEqual(ana2.state.tx.map(t => t.desc), ['MERCADO DA CASA', 'LUZ']);
  await bia.switchTo(''); assert.equal(bia.state.tx.length, 0, 'o pessoal da Bia continua separado');
  const tudo = JSON.stringify(n); for (const t of ['SO DA ANA', 'MERCADO', 'Casa', 'LUZ']) assert.ok(!tudo.includes(t), 'vazou ' + t);
  await ana2.switchTo(gid); assert.ok(!JSON.stringify(ana2.state).includes('"key"'), 'a chave do grupo não entra no cofre do grupo');
});
test('troca de espaço não perde gravação pendente e restaurar cópia antiga não apaga as chaves dos grupos', async () => {
  const n = new Nuvem(), s = new Session(n.conta()); await s.signUp('ana@x.co', PW); const gid = await s.createGroup('Casa');
  await s.switchTo(gid); s.state.rules.push({ key: 'grupo', dir: 'out', cat: 'lazer' }); const p1 = s.save(); await s.switchTo(''); s.state.rules.push({ key: 'pessoal', dir: 'out', cat: 'lazer' }); await Promise.all([p1, s.save()]);
  const s2 = new Session(n.conta()); await s2.signIn('ana@x.co', PW); assert.deepEqual(s2.state.rules.map(r => r.key), ['pessoal']); await s2.switchTo(gid); assert.deepEqual(s2.state.rules.map(r => r.key), ['grupo']);
  await s2.switchTo(''); s2.state = normalizeState({ tx: [] }); await s2.save(); assert.equal(s2.groups.length, 1);
  await s2.leaveGroup(gid); assert.equal(s2.groups.length, 0); assert.equal(s2.active, '');
});
test('modo local não oferece compartilhamento', async () => { const s = new Session(new Mem()); s.backend.shared = false; await s.signUp(E, PW); await assert.rejects(s.createGroup('Casa'), /nuvem/); });
