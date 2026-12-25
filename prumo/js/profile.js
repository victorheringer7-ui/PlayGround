import { CLASSES } from './state.js';
import { plain } from './parsers.js';

/* Pesos, cortes, travas e notas de risco por classe são ESTIMATIVA INTERNA. Eixos: Resolução CVM 30. Tetos: ANBIMA (2023). */
export const QUESTIONS = [
  { id: 'prazo', axis: 'objetivos', q: 'Por quanto tempo você pretende deixar a maior parte do dinheiro investida?', o: ['Menos de 1 ano', 'De 1 a 3 anos', 'De 3 a 8 anos', 'Mais de 8 anos'] },
  { id: 'finalidade', axis: 'objetivos', q: 'Qual é a principal finalidade dos seus investimentos?', o: ['Preservar o que já tenho', 'Uma compra ou projeto definido', 'Aumentar o patrimônio aos poucos', 'Buscar o maior crescimento no longo prazo'] },
  { id: 'perda', axis: 'objetivos', q: 'Seus investimentos caíram 15% em um mês. O que você faz?', o: ['Resgato tudo', 'Resgato uma parte', 'Mantenho e acompanho', 'Mantenho e avalio investir mais'] },
  { id: 'renda', axis: 'financeira', q: 'Como é a sua renda?', o: ['Sem renda fixa no momento', 'Autônoma ou variável', 'Fixa, com alguma incerteza', 'Fixa e estável'] },
  { id: 'reserva', axis: 'financeira', q: 'Quanto você tem guardado para emergências?', o: ['Nada', 'Até 3 meses de gastos', 'De 3 a 6 meses de gastos', 'Mais de 6 meses de gastos'] },
  { id: 'necessidade', axis: 'financeira', q: 'Que parte do dinheiro investido você deve precisar nos próximos 12 meses?', o: ['Quase tudo', 'Cerca de metade', 'Uma pequena parte', 'Nada'] },
  { id: 'produtos', axis: 'conhecimento', q: 'Com quais produtos você tem familiaridade?', o: ['Só poupança', 'CDB, LCI, LCA ou Tesouro Direto', 'Também fundos e fundos imobiliários', 'Também ações, ETFs ou exterior'] },
  { id: 'experiencia', axis: 'conhecimento', q: 'Há quanto tempo você investe além da poupança?', o: ['Nunca investi', 'Menos de 1 ano', 'De 1 a 5 anos', 'Mais de 5 anos'] },
  { id: 'frequencia', axis: 'conhecimento', q: 'Com que frequência você fez aplicações nos últimos 12 meses?', o: ['Nenhuma vez', 'De 1 a 3 vezes', 'De 4 a 12 vezes', 'Mais de 12 vezes'] },
];
export const AXES = { objetivos: ['Objetivos', 0.4], financeira: ['Situação financeira', 0.3], conhecimento: ['Conhecimento', 0.3] };
export const PROFILES = { conservador: { name: 'Conservador', cap: 1.5, text: 'Prioriza preservar o capital e ter o dinheiro disponível.' }, moderado: { name: 'Moderado', cap: 3, text: 'Aceita oscilações em parte da carteira para buscar retorno maior.' }, arrojado: { name: 'Arrojado', cap: 5, text: 'Tolera oscilações fortes em troca de crescimento no longo prazo.' } };

export function evaluate(a) {
  if (!a || QUESTIONS.some(q => !Number.isInteger(a[q.id]))) return null;
  const axes = {}; for (const k in AXES) { const qs = QUESTIONS.filter(q => q.axis === k); axes[k] = Math.round(qs.reduce((s, q) => s + a[q.id], 0) / (qs.length * 3) * 100); }
  const score = Math.round(Object.entries(AXES).reduce((s, [k, [, w]]) => s + axes[k] * w, 0));
  let level = score < 40 ? 0 : score < 70 ? 1 : 2; const limits = [];
  const cap = (n, why) => { if (level > n) { level = n; limits.push(why); } };
  if (a.prazo === 0) cap(0, 'prazo menor que 1 ano limita o perfil a conservador');
  if (a.necessidade === 0) cap(0, 'precisar de quase todo o dinheiro em 12 meses limita o perfil a conservador');
  if (a.produtos === 0 && a.experiencia === 0) cap(1, 'falta de experiência limita o perfil a moderado');
  if (a.reserva === 0) cap(1, 'falta de reserva de emergência limita o perfil a moderado');
  return { score, axes, id: ['conservador', 'moderado', 'arrojado'][level], limits };
}
export const reserveTarget = a => a && a.renda <= 1 ? [6, 12] : [3, 6];

export const RISK = { posfixado: 0.75, prefixado: 1.5, ipca: 2, fundos: 2.5, fii: 3, etf: 3.5, acoes: 4, exterior: 4, cripto: 5, outros: 3 };
export const FGC_LIMIT = 25000000;
const fgcCovered = a => /^\s*(cdb|rdb|lci|lca|lc)\b/i.test(a.name);

export function portfolio(assets) {
  const total = assets.reduce((s, a) => s + a.value, 0), byClass = {}, issuers = new Map();
  for (const a of assets) { byClass[a.cls] = (byClass[a.cls] || 0) + a.value; const i = (a.issuer || '').trim(); if (i && i !== 'Tesouro Nacional') { const k = plain(i), e = issuers.get(k) || { name: i, value: 0, fgc: 0 }; e.value += a.value; if (fgcCovered(a)) e.fgc += a.value; issuers.set(k, e); } }
  const risk = total ? assets.reduce((s, a) => s + a.value * RISK[a.cls], 0) / total : 0;
  return { total, risk, liquid: assets.filter(a => a.liquid).reduce((s, a) => s + a.value, 0), byClass: Object.entries(byClass).map(([cls, value]) => ({ cls, name: CLASSES[cls], value, pct: value / total * 100 })).sort((x, y) => y.value - x.value), issuers: [...issuers.values()].sort((x, y) => y.value - x.value) };
}
export function taxNote(a) {
  if (/^\s*(lci|lca|cri|cra|lig)\b/i.test(a.name)) return !a.issue ? 'IR a confirmar: informe a emissão' : a.issue >= '2027-01-01' ? 'IR de 5% na fonte' : 'Isento de IR (emitido até 2026)';
  return { posfixado: 'IR de 22,5% a 15%, conforme o prazo', prefixado: 'IR de 22,5% a 15%, conforme o prazo', ipca: 'IR de 22,5% a 15%, conforme o prazo' }[a.cls] || '';
}

/* ---------- Referências publicadas (iguais para todos do mesmo perfil) ---------- */
export const REF_DATE = '25/12/2026';
export const MARKET = [
  ['Selic', '13,75% ao ano', 'Copom, 09/12/2026', 'https://www.bcb.gov.br/content/copom/atascopom/Copom283-not20261209283.pdf'],
  ['IPCA em 12 meses', '4,82%', 'IBGE, novembro de 2026', 'https://ftp.ibge.gov.br/Precos_Indices_de_Precos_ao_Consumidor/IPCA/Fasciculo_Indicadores_IBGE/ipca-inpc_202611caderno.pdf'],
  ['Cobertura do FGC', 'R$ 250 mil por instituição', 'até R$ 1 milhão a cada 4 anos', 'https://borainvestir.b3.com.br/colunistas/professor-mira/o-que-muda-no-fgc-a-partir-de-2026-e-como-isso-afeta-seus-investimentos/'],
];
export const SOURCES = [
  ['Genial, dezembro de 2026', 'https://analisa.genialinvestimentos.com.br/macro-strategy/alocacao/Alocacao-Sugerida--Dezembro-de-2026'],
  ['Santander, maio de 2026', 'https://cms.santander.com.br/sites/WPS/documentos/arq-recomendacao-mensal-de-investimentos-2026/26-05-18_163726_recomendacao-mensal-de-investimentos-maio.pdf'],
  ['C6 Bank, estimado em dezembro de 2025', 'https://cms-assets-p.c6bank.com.br/uploads/estrategia-assessoria-nivel-1.pdf'],
];
/** Menor e maior percentual encontrados nas publicações acima. */
export const RANGES = {
  conservador: { posfixado: [35, 71.5], prefixado: [0, 25], ipca: [22, 30], exterior: [0, 10] },
  moderado: { posfixado: [25, 42], prefixado: [12, 20], ipca: [25, 25], acoes: [10, 10], exterior: [20, 20] },
  arrojado: null, // só a faixa de renda fixa total foi encontrada
};
export const FIXED_TOTAL = { conservador: [90, 100], moderado: [70, 80], arrojado: [30, 50] };
export const STUDY = {
  posfixado: ['CDB, LCI, LCA e Tesouro Selic que acompanham a taxa de juros.', 'Costuma oscilar pouco. A liquidez depende do título.'],
  prefixado: ['A taxa é conhecida na compra.', 'O preço oscila se for vendido antes do vencimento.'],
  ipca: ['Rende a inflação mais uma taxa fixa.', 'Oscila bastante antes do vencimento, principalmente nos prazos longos.'],
  fundos: ['Um gestor aplica o dinheiro de vários cotistas.', 'Confira taxas, prazo de resgate e política do fundo.'],
  fii: ['Cotas de imóveis ou de títulos imobiliários, negociadas em bolsa.', 'Cota e rendimentos variam. Ganho na venda paga 20% de IR.'],
  etf: ['Fundos negociados em bolsa que seguem um índice.', 'Diversificam em uma única cota, mas acompanham as quedas do índice.'],
  acoes: ['Participação em empresas listadas.', 'Oscilação alta. Ganho paga 15% de IR, com isenção para vendas de até R$ 20 mil no mês.'],
  exterior: ['Ativos de outros países, inclusive por BDRs.', 'Somam o risco do ativo ao da variação do câmbio.'],
  cripto: ['Ativos digitais como o Bitcoin.', 'Oscilação extrema e sem cobertura do FGC.'],
};
/** Classes cujo risco cabe no teto do perfil. Lista igual para todas as pessoas do mesmo perfil. */
export const studyClasses = id => Object.keys(STUDY).map(cls => ({ cls, name: CLASSES[cls], risk: RISK[cls], fits: RISK[cls] <= PROFILES[id].cap }));
