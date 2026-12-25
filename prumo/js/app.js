import { makeBackend } from './backend.js'; import { Session } from './session.js'; import { LOCK_MINUTES } from './config.js';
import { h, svg, toast, campo, icone, prumo, janela, confirmar, some } from './ui.js'; import { TELAS } from './telas.js'; import { summary, months } from './finance.js';

if (top !== self) { document.documentElement.replaceChildren(); throw new Error('O Prumo não abre dentro de outra página.'); }
const root = document.getElementById('app'), backend = makeBackend();
let s = null, status = '', timer, retry;
export const app = { get state() { return s.state; }, get session() { return s; }, mes: '', filtro: '', periodo: '', params: {}, ir(t, p = {}) { app.params = p; if (location.hash === '#' + t) tela(); else location.hash = t; }, salvar() { s.save(); tela(); }, tela, sair };

const GRUPOS = [['Acompanhar', [['visao', 'Visão geral', 'painel'], ['relatorio', 'Relatório', 'relatorio']]], ['Dinheiro', [['lancamentos', 'Lançamentos', 'lista'], ['importar', 'Importar arquivos', 'importar'], ['centros', 'Centros de custo', 'centros']]], ['Investimentos', [['carteira', 'Carteira', 'carteira'], ['perfil', 'Perfil do investidor', 'perfil']]], ['Conta', [['conta', 'Segurança e dados', 'cadeado']]]];

function tela() {
  if (!s?.state) return;
  some();
  let id = location.hash.slice(1); if (!TELAS[id]) id = 'visao';
  const ms = months(s.state); if (!ms.includes(app.mes)) app.mes = ms.at(-1) || '';
  const rev = summary(s.state, '').review, focus = document.activeElement?.id, y = scrollY, same = root.dataset.tela === id;
  const espaco = s.groups.length > 0 && h('label', { class: 'espaco' }, h('span', null, 'Finanças'), h('select', { id: 'espaco', value: s.active, onchange: e => trocaEspaco(e.target.value) }, h('option', { value: '' }, 'Pessoal'), s.groups.map(g => h('option', { value: g.id }, g.name))));
  const lado = h('nav', { class: 'lado', id: 'menu', 'aria-label': 'Menu principal' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Prumo'), espaco,
    GRUPOS.map(([g, it]) => h('div', { class: 'grupo' }, h('h2', null, g), it.map(([k, n, ic]) => h('a', { href: '#' + k, 'aria-current': k === id && 'page', onclick: () => { app.params = {}; root.classList.remove('aberto'); if (k === id) tela(); } }, icone(ic), n, k === 'lancamentos' && rev > 0 && h('span', { class: 'selo', title: 'Lançamentos para revisar' }, rev, h('span', { class: 'vh' }, ' para revisar')))))),
    h('footer', null, h('span', null, s.email), h('span', { id: 'status' }, status), h('button', { onclick: () => sairPedido() }, backend.remote ? 'Sair' : 'Trancar')));
  const [titulo, fn] = TELAS[id], main = h('main', { tabindex: -1 }); main.append(...[fn(app, titulo)].flat());
  root.replaceChildren(h('div', { class: 'topo' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Prumo'), s.active && h('span', { class: 'espaco-topo' }, s.spaceName), h('button', { 'aria-controls': 'menu', onclick: () => root.classList.toggle('aberto') }, 'Menu')), h('div', { class: 'veu', onclick: () => root.classList.remove('aberto') }), h('div', { class: 'casca' }, lado, main));
  root.dataset.tela = id; document.title = `${titulo} | Prumo`; scrollTo(0, same ? y : 0);
  if (same && focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
/** Troca entre as finanças pessoais e as de um grupo compartilhado. */
async function trocaEspaco(id) {
  try { await s.switchTo(id); app.mes = app.filtro = app.periodo = ''; app.params = {}; root.classList.remove('aberto'); tela(); toast(`Você está em: ${s.spaceName}.`); }
  catch (x) { toast(x.message, true); tela(); }
}
app.trocaEspaco = trocaEspaco;
async function sairPedido() { if (s?.unsaved && !await confirmar('Há uma alteração sem salvar', 'A última alteração ainda não foi gravada. Se sair agora, ela se perde.', 'Sair mesmo assim')) return; sair(); }
async function sair(msg) { clearTimeout(timer); clearTimeout(retry); const x = s; s = null; document.querySelectorAll('dialog').forEach(d => d.close()); root.replaceChildren(); history.replaceState(null, '', location.pathname); app.params = {}; app.mes = app.filtro = app.periodo = ''; await x?.lock(); acesso('entrar'); if (msg) toast(msg); }
/** Tranca por inatividade, mas nunca com alteração sem gravar: tenta gravar de novo e adia um minuto. */
function vigia() { clearTimeout(timer); if (s?.state) timer = setTimeout(inativo, LOCK_MINUTES * 60000); }
function inativo() {
  if (!s?.state) return;
  if (!s.unsaved) return sair('Tranquei o app por inatividade.');
  s.save(); timer = setTimeout(inativo, 60000);
  toast('Não tranquei o app porque há uma alteração sem salvar. Estou tentando gravar de novo.', true);
}
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, vigia, { passive: true });
addEventListener('hashchange', () => { if (s?.state) tela(); });
addEventListener('beforeunload', e => { if (s?.unsaved) e.preventDefault(); });

function abrir(novo) {
  s = novo; status = backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador';
  s.onStatus = (k, m) => { status = k === 'salvando' ? 'Salvando…' : k === 'salvo' ? (backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador') : 'Não foi salvo'; const el = document.getElementById('status'); if (el) el.textContent = status; if (k === 'erro') { toast(`${m} A última alteração ainda não foi salva. Vou tentar de novo em 30 segundos.`, true); clearTimeout(retry); retry = setTimeout(() => { if (s?.dirty && !s.pending) s.save(); }, 30000); } };
  s.onConflict = () => { tela(); toast('Os dados mudaram em outro aparelho ou aba. Carreguei a versão mais nova; refaça a última alteração.', true); };
  if (!location.hash) history.replaceState(null, '', '#visao'); tela(); vigia();
  if (!backend.remote) navigator.storage?.persist?.().catch(() => {}); // pede ao navegador para não apagar o cofre sozinho
}

/* ---------- Cadastro, login e recuperação ---------- */
export function senhaValida(p, email) { if (p.length < 12) throw new Error('Use pelo menos 12 caracteres. Uma frase curta funciona bem.'); if (p.length > 200) throw new Error('Use até 200 caracteres.'); if (new Set(p).size < 5 || p.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) throw new Error('Senha fácil de adivinhar. Evite repetições e partes do seu e-mail.'); return p; }
const senha = (name, auto) => h('input', { type: 'password', name, required: true, autocomplete: auto, maxlength: 200 });
const mail = v => h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username', maxlength: 200, value: v || '' });
const iguais = f => { if (f.get('nova') !== f.get('repete')) throw new Error('As duas senhas estão diferentes.'); return senhaValida(f.get('nova'), f.get('email') || ''); };

export const mostrarChave = k => janela('Guarde sua chave de recuperação', h('div', { class: 'pilha' }, h('p', null, 'Ela é a única forma de abrir seus dados se você esquecer a senha. Não será mostrada de novo e não temos cópia.'), h('div', { class: 'chave' }, k), h('button', { type: 'button', class: 'bt', onclick: async () => { try { await navigator.clipboard.writeText(k); toast('Chave copiada.'); } catch { toast('Não consegui copiar. Selecione e copie a chave.', true); } } }, 'Copiar chave'), h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', required: true }), 'Guardei a chave em local seguro, fora deste aparelho')), { ok: 'Continuar', cancelar: null });

function quadro(form) {
  root.className = ''; root.removeAttribute('data-tela'); document.title = 'Prumo: finanças e investimentos';
  root.replaceChildren(h('div', { class: 'acesso' }, h('aside', null, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Prumo'), h('p', { class: 'frase' }, 'Veja para onde vai o dinheiro e se a carteira está no prumo do seu perfil.'), h('p', null, 'Seus dados são cifrados neste aparelho antes de serem gravados. Só a sua senha ou a sua chave de recuperação os abre.'), prumo({ risco: 2.2, teto: 3, perfil: 'Moderado', claro: true })), h('main', { class: 'quadro' }, form)));
}
function formulario(kids, botao, fn) {
  const err = h('div', { role: 'alert' }), b = h('button', { class: 'bt pri', style: { justifyContent: 'center' } }, botao);
  return h('form', { onsubmit: async e => { e.preventDefault(); err.replaceChildren(); b.disabled = true; b.textContent = 'Aguarde…'; try { await fn(new FormData(e.target)); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } finally { b.disabled = false; b.textContent = botao; } } }, kids, err, b);
}
function acesso(aba, email, aviso) {
  const abas = h('div', { class: 'abas', role: 'tablist' }, [['entrar', 'Entrar'], ['criar', 'Criar conta']].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === aba), onclick: () => acesso(k) }, n)));
  const local = !backend.remote && h('p', { class: 'nota' }, 'Modo local: a conta existe só neste navegador. Limpar os dados do navegador apaga o cofre, então exporte uma cópia de vez em quando.');
  if (aba === 'entrar') quadro(formulario([abas, aviso && h('p', { class: 'nota' }, aviso), campo('E-mail', mail(email)), campo('Senha', senha('senha', 'current-password'))].concat(local || []), 'Entrar', async f => {
    const n = new Session(backend), r = await n.signIn(f.get('email'), f.get('senha')); if (r.recoveryKey) await mostrarChave(r.recoveryKey); abrir(n);
  }));
  else quadro(formulario([abas, campo('E-mail', mail(email)), campo('Crie uma senha', senha('nova', 'new-password'), 'Pelo menos 12 caracteres. Prefira uma frase.'), campo('Repita a senha', senha('repete', 'new-password')), h('label', { class: 'marca-linha peq' }, h('input', { type: 'checkbox', required: true }), h('span', null, 'Concordo com o uso dos meus dados financeiros para gerar os relatórios deste app. Eles ficam cifrados, não são compartilhados, e posso exportar ou excluir tudo quando quiser.'))].concat(local || []), 'Criar conta', async f => {
    iguais(f); const n = new Session(backend), r = await n.signUp(f.get('email'), f.get('nova'));
    if (r.confirmEmail) return acesso('entrar', f.get('email'), 'Enviamos um link para o seu e-mail. Confirme e depois entre com a sua senha.');
    await mostrarChave(r.recoveryKey); abrir(n);
  }));
  if (aba === 'entrar') root.querySelector('form').append(h('button', { type: 'button', class: 'bt txt', onclick: () => esqueci() }, 'Esqueci a senha'));
}
const camposNova = () => [campo('Chave de recuperação', h('input', { name: 'chave', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-…' })), campo('Nova senha', senha('nova', 'new-password'), 'Pelo menos 12 caracteres.'), campo('Repita a nova senha', senha('repete', 'new-password'))];
const voltar = () => h('button', { type: 'button', class: 'bt txt', onclick: () => acesso('entrar') }, 'Voltar para Entrar');
function esqueci() {
  if (backend.remote) { quadro(formulario([h('h1', null, 'Redefinir a senha'), h('p', null, 'Enviaremos um link para o seu e-mail. Tenha a chave de recuperação em mãos: sem ela, não há como abrir os dados.'), campo('E-mail', mail())], 'Enviar link', async f => { await backend.requestRecovery(f.get('email')); acesso('entrar', f.get('email'), 'Se houver uma conta com esse e-mail, o link chega em alguns minutos.'); })); }
  else quadro(formulario([h('h1', null, 'Redefinir a senha'), campo('E-mail', mail()), ...camposNova()], 'Redefinir senha', async f => { iguais(f); const n = new Session(backend); await n.recover(f.get('email'), f.get('chave'), f.get('nova')); abrir(n); toast('Senha redefinida.'); }));
  root.querySelector('form').append(voltar());
}
async function inicio() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has('access_token') || p.has('error_code')) {
    history.replaceState(null, '', location.pathname);
    if (!backend.remote || p.has('error_code')) return acesso('entrar', '', 'O link expirou ou já foi usado. Peça outro em Esqueci a senha.');
    if (p.get('type') !== 'recovery') return acesso('entrar', '', 'E-mail confirmado. Entre com a sua senha.');
    try {
      const email = await backend.adoptLink(p);
      quadro(formulario([h('h1', null, 'Definir nova senha'), h('p', { class: 'mudo' }, email), ...camposNova()], 'Redefinir senha', async f => { f.set('email', email); iguais(f); const n = new Session(backend); await n.recover(email, f.get('chave'), f.get('nova')); abrir(n); toast('Senha redefinida.'); }));
      root.querySelector('form').append(h('button', { type: 'button', class: 'bt txt perigo', onclick: () => janela('Apagar tudo e recomeçar', h('p', null, 'Sem a chave de recuperação, seus dados não podem ser abertos por ninguém. Esta opção exclui a conta e os dados para você criar outra.'), { ok: 'Excluir conta', perigo: true, onOk: async () => { await backend.deleteAccount(); acesso('criar', email); } }) }, 'Não tenho a chave'));
    } catch (e) { acesso('entrar', '', e.message); }
    return;
  }
  acesso('entrar');
}
export const recomecar = () => { s = null; clearTimeout(timer); history.replaceState(null, '', location.pathname); acesso('criar'); };
inicio();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
