import * as C from './crypto.js';
import { Conflict } from './backend.js';
import { emptyState, normalizeState } from './state.js';

/** Cofre aberto: chave e dados existem só na memória desta aba. */
export class Session {
  #dek; #env; #rev; #queue = Promise.resolve(); pending = 0; dirty = false; onStatus = () => {}; onConflict = () => {};
  constructor(backend) { this.backend = backend; }
  #id() { return this.backend.uid; }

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
    this.#dek = dek; this.#env = env; this.email = C.normEmail(email); this.state = emptyState();
    this.state.consent = { version: '2026-12', date: new Date().toISOString() };
    this.#rev = await this.backend.create({ ...env, data: await C.sealState(dek, this.#id(), this.state) });
    return { recoveryKey };
  }
  async #adopt(rec, email) {
    const { data, ...env } = rec.payload; this.#env = env; this.#rev = rec.rev; this.email = C.normEmail(email);
    this.state = normalizeState(await C.openState(this.#dek, this.#id(), data));
  }
  async #write(env = this.#env) { this.#rev = await this.backend.save({ ...env, data: await C.sealState(this.#dek, this.#id(), this.state) }, this.#rev); this.#env = env; }

  /** Há alteração que ainda não chegou ao cofre (gravando agora ou com falha na última tentativa). */
  get unsaved() { return this.pending > 0 || this.dirty; }
  /** Grava em fila, para nunca haver duas gravações simultâneas. */
  save() {
    this.pending++; this.onStatus('salvando');
    this.#queue = this.#queue.then(async () => {
      try { if (this.pending === 1) { await this.#write(); this.dirty = false; this.onStatus('salvo'); } }
      catch (e) {
        // Um erro aqui não pode quebrar a fila: as próximas gravações precisam continuar rodando.
        if (e instanceof Conflict) { try { await this.#adopt(await this.backend.load(), this.email); this.dirty = false; this.onConflict(); this.onStatus('salvo'); } catch (x) { this.dirty = true; this.onStatus('erro', x.message); } }
        else { this.dirty = true; this.onStatus('erro', e.message); }
      } finally { this.pending--; }
    });
    return this.#queue;
  }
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
  async lock() { await this.#queue; this.#dek = null; this.#env = null; this.state = null; await this.backend.signOut(); }
}
