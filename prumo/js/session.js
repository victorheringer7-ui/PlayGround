import * as C from './crypto.js';
import { Conflict } from './backend.js';
import { emptyState, normalizeState } from './state.js';

/** Junta as listas de grupos sem perder nenhuma chave (por exemplo, ao restaurar uma cópia antiga). */
const juntaGrupos = (atual = [], novo = []) => [...atual, ...novo.filter(g => !atual.some(a => a.id === g.id))];

/**
 * Cofre aberto: chave e dados existem só na memória desta aba.
 * Além do cofre pessoal, a pessoa pode abrir grupos de finanças compartilhadas. Cada grupo tem um cofre
 * próprio, cifrado com a chave do grupo, que fica guardada dentro do cofre pessoal de cada membro.
 */
export class Session {
  #dek; #env; #rev; #queue = Promise.resolve(); #personal = null; #groups = new Map(); #todo = new Set();
  pending = 0; dirty = false; active = ''; onStatus = () => {}; onConflict = () => {};
  constructor(backend) { this.backend = backend; }
  #id() { return this.backend.uid; }

  /** Dados do espaço aberto: '' é o pessoal; outro valor é o id de um grupo. */
  get state() { return this.active ? this.#groups.get(this.active)?.state ?? null : this.#personal; }
  set state(v) {
    if (this.active) { v.groups = []; this.#groups.get(this.active).state = v; }
    else { v.groups = juntaGrupos(this.#personal?.groups, v.groups); this.#personal = v; }
  }
  /** Grupos de que a pessoa participa: [{id, name}]. */
  get groups() { return (this.#personal?.groups || []).map(({ id, name }) => ({ id, name })); }
  get spaceName() { return this.active ? this.groups.find(g => g.id === this.active)?.name || 'Grupo' : 'Pessoal'; }

  async signUp(email, password) {
    const k = await C.deriveFromPassword(email, password);
    const { session } = await this.backend.signUp(email, k.auth);
    return session ? this.#create(email, k.kek) : { confirmEmail: true };
  }
  async signIn(email, password) {
    const k = await C.deriveFromPassword(email, password);
    await this.backend.signIn(email, k.auth);
    const rec = await this.backend.load();
    if (!rec) return this.#create(email, k.kek);           // primeiro acesso após confirmar o e-mail
    this.#dek = await C.unlockWithPassword(rec.payload, this.#id(), k.kek);
    await this.#adopt(rec, email); return {};
  }
  async #create(email, kek) {
    const recoveryKey = C.newRecoveryKey();
    const { env, dek } = await C.createEnvelope(this.#id(), kek, recoveryKey);
    this.#dek = dek; this.#env = env; this.email = C.normEmail(email); this.#personal = emptyState();
    this.#personal.consent = { version: '2026-12', date: new Date().toISOString() };
    this.#rev = await this.backend.create({ ...env, data: await C.sealState(dek, this.#id(), this.#personal) });
    return { recoveryKey };
  }
  async #adopt(rec, email) {
    const { data, ...env } = rec.payload; this.#env = env; this.#rev = rec.rev; this.email = C.normEmail(email);
    this.#personal = normalizeState(await C.openState(this.#dek, this.#id(), data));
  }
  async #write(env = this.#env) { this.#rev = await this.backend.save({ ...env, data: await C.sealState(this.#dek, this.#id(), this.#personal) }, this.#rev); this.#env = env; }
  async #writeGroup(id) {
    const g = this.#groups.get(id); if (!g) return;
    try { g.rev = await this.backend.saveGroup(id, { v: 1, data: await C.sealGroup(g.key, id, g.state) }, g.rev); }
    catch (e) { if (e instanceof Conflict) e.target = id; throw e; }
  }
  async #loadGroup(id) {
    const entry = this.#personal.groups.find(g => g.id === id); if (!entry) throw new Error('Grupo não encontrado.');
    const rec = await this.backend.loadGroup(id); if (!rec) throw new Error('Você não tem mais acesso a este grupo.');
    const key = await C.importGroupKey(entry.key), state = normalizeState(await C.openGroup(key, id, rec.payload.data)); state.groups = [];
    this.#groups.set(id, { key, rev: rec.rev, state });
  }

  /** Há alteração que ainda não chegou ao cofre (gravando agora ou com falha na última tentativa). */
  get unsaved() { return this.pending > 0 || this.dirty; }
  /** Grava em fila, para nunca haver duas gravações simultâneas. Guarda qual cofre mudou, mesmo se a pessoa trocar de espaço. */
  save() {
    this.#todo.add(this.active); this.pending++; this.onStatus('salvando');
    this.#queue = this.#queue.then(async () => {
      try {
        if (this.pending === 1) {
          for (const t of [...this.#todo]) { if (t) await this.#writeGroup(t); else await this.#write(); this.#todo.delete(t); }
          this.dirty = false; this.onStatus('salvo');
        }
      } catch (e) {
        // Um erro aqui não pode quebrar a fila: as próximas gravações precisam continuar rodando.
        if (e instanceof Conflict) {
          const t = e.target || '';
          try { if (t) await this.#loadGroup(t); else await this.#adopt(await this.backend.load(), this.email); this.#todo.delete(t); this.dirty = this.#todo.size > 0; this.onConflict(); this.onStatus(this.dirty ? 'erro' : 'salvo', 'Outra alteração ainda não foi gravada.'); }
          catch (x) { this.dirty = true; this.onStatus('erro', x.message); }
        } else { this.dirty = true; this.onStatus('erro', e.message); }
      } finally { this.pending--; }
    });
    return this.#queue;
  }

  /* ---------- Finanças compartilhadas ---------- */
  #precisaNuvem() { if (!this.backend.shared) throw new Error('Para compartilhar as finanças, a nuvem precisa estar ligada.'); }
  /** Abre o espaço pessoal ('') ou um grupo. */
  async switchTo(id) {
    if (id && !this.#groups.has(id)) await this.#loadGroup(id);
    this.active = id;
  }
  async createGroup(name) {
    this.#precisaNuvem(); await this.#queue;
    const id = crypto.randomUUID(), { raw, key } = await C.newGroupKey(), state = emptyState();
    await this.backend.createGroup(id, { v: 1, data: await C.sealGroup(key, id, state) });
    this.#personal.groups.push({ id, name: String(name).trim().slice(0, 60) || 'Grupo', key: raw });
    this.#groups.set(id, { key, rev: 1, state });
    await this.#salvaPessoal('O grupo foi criado, mas não consegui gravar a chave no seu cofre. Não saia do app e tente de novo.');
    return id;
  }
  async #salvaPessoal(msg) { const a = this.active; this.active = ''; try { await this.save(); } finally { this.active = a; } if (this.dirty) throw new Error(msg); }
  /** Gera um convite de uso único. O código vai para a outra pessoa por um canal privado; o servidor só guarda o resumo. */
  async invite(id) {
    this.#precisaNuvem();
    const g = this.#personal.groups.find(x => x.id === id); if (!g) throw new Error('Grupo não encontrado.');
    const code = C.newInviteCode();
    await this.backend.createInvite(id, await C.inviteHash(code), await C.sealInvite(code, { id: g.id, name: g.name, key: g.key }));
    return code;
  }
  async acceptInvite(code) {
    this.#precisaNuvem(); await this.#queue;
    const r = await this.backend.acceptInvite(await C.inviteHash(code)), g = await C.openInvite(code, r.sealed);
    if (g.id !== r.group_id) throw new Error('Convite inválido.');
    if (!this.#personal.groups.some(x => x.id === g.id)) this.#personal.groups.push({ id: g.id, name: String(g.name || 'Grupo').slice(0, 60), key: g.key });
    await this.#salvaPessoal('Você entrou no grupo, mas não consegui gravar a chave no seu cofre. Não saia do app e tente de novo.');
    return g.id;
  }
  async leaveGroup(id) {
    this.#precisaNuvem(); await this.#queue;
    await this.backend.leaveGroup(id);
    this.#personal.groups = this.#personal.groups.filter(g => g.id !== id); this.#groups.delete(id); this.#todo.delete(id);
    if (this.active === id) this.active = '';
    await this.#salvaPessoal('Você saiu do grupo, mas não consegui atualizar o seu cofre. Tente de novo.');
  }
  async renameGroup(id, name) { const g = this.#personal.groups.find(x => x.id === id); if (!g) return; g.name = String(name).trim().slice(0, 60) || g.name; await this.#salvaPessoal('Não consegui gravar o novo nome.'); }
  members(id) { this.#precisaNuvem(); return this.backend.groupPeople(id); }
  removeMember(id, userId) { this.#precisaNuvem(); return this.backend.removeMember(id, userId); }

  /* ---------- Senha e recuperação (sempre do cofre pessoal) ---------- */
  async changePassword(current, next) {
    await this.#queue;
    const old = await C.deriveFromPassword(this.email, current), nw = await C.deriveFromPassword(this.email, next);
    let r; try { r = await C.rewrap(this.#env, this.#id(), { kek: old.kek }, nw.kek); } catch { throw new Error('A senha atual não confere.'); }
    await this.#commitPassword(r, nw.auth);
  }
  async #commitPassword({ env, dek }, auth) {
    this.#dek = dek; await this.#write(env);              // aceita a senha antiga e a nova até o servidor confirmar
    await this.backend.changeAuth(auth);
    const { pwdPrev, ...clean } = env; await this.#write(clean);
  }
  async newRecovery(password) {
    await this.#queue;
    const k = await C.deriveFromPassword(this.email, password), key = C.newRecoveryKey();
    let r; try { r = await C.rewrap(this.#env, this.#id(), { kek: k.kek }, null, key); } catch { throw new Error('A senha não confere.'); }
    await this.#write(r.env); return key;
  }
  /** Exige uma sessão já aberta pelo link do e-mail (nuvem) ou um cofre local. */
  async recover(email, recoveryKey, next) {
    if (!this.backend.remote) { try { await this.backend.signIn(email); } catch { throw new Error('Não há cofre para este e-mail neste navegador.'); } }
    const rec = await this.backend.load(); if (!rec) throw new Error('Esta conta ainda não tem dados. Entre com a nova senha.');
    const nw = await C.deriveFromPassword(email, next), r = await C.rewrap(rec.payload, this.#id(), { recovery: recoveryKey }, nw.kek);
    this.#dek = r.dek; await this.#adopt(rec, email);
    const { data, ...env } = r.env; await this.#commitPassword({ env, dek: r.dek }, nw.auth);
  }
  async checkPassword(password) { const k = await C.deriveFromPassword(this.email, password); try { await C.unlockWithPassword(this.#env, this.#id(), k.kek); } catch { throw new Error('A senha não confere.'); } }
  async lock() { await this.#queue; this.#dek = null; this.#env = null; this.#personal = null; this.#groups.clear(); this.#todo.clear(); this.active = ''; await this.backend.signOut(); }
}
