import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { normEmail, b64 } from './crypto.js';

export class Conflict extends Error { constructor() { super('Os dados mudaram em outro aparelho ou aba.'); } }

/** Cofre cifrado guardado só neste navegador. */
class LocalBackend {
  remote = false; shared = false; // grupos compartilhados exigem a nuvem
  async #key(email) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('prumo-local:' + normEmail(email))); return b64(h).replace(/[+/=]/g, '').slice(0, 24); }
  async signUp(email) { this.uid = await this.#key(email); if (await this.load()) throw new Error('Já existe um cofre para este e-mail neste navegador. Use Entrar.'); return { session: true }; }
  async signIn(email) { this.uid = await this.#key(email); if (!await this.load()) throw new Error('E-mail ou senha incorretos.'); }
  async load() { const v = localStorage.getItem('prumo.cofre.' + this.uid); return v ? JSON.parse(v) : null; }
  #put(rec) {
    try { localStorage.setItem('prumo.cofre.' + this.uid, JSON.stringify(rec)); }
    catch { throw new Error('O armazenamento deste navegador está cheio. Exporte seus dados e apague importações antigas.'); }
    return rec.rev;
  }
  async create(payload) { return this.#put({ payload, rev: 1 }); }
  async save(payload, rev) { const cur = await this.load(); if (!cur || cur.rev !== rev) throw new Conflict(); return this.#put({ payload, rev: rev + 1 }); }
  async changeAuth() {}
  async deleteAccount() { localStorage.removeItem('prumo.cofre.' + this.uid); }
  async signOut() { this.uid = null; }
}

/** Supabase por HTTP direto. A senha original nunca sai do aparelho: vai só a chave de autenticação derivada. */
class SupabaseBackend {
  remote = true; shared = true;
  #s = null;
  constructor(url, key) { this.url = url.replace(/\/+$/, ''); this.key = key; }
  async #http(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
    if (auth && this.#s && Date.now() > this.#s.exp - 60000) await this.#refresh();
    let r;
    try {
      r = await fetch(this.url + path, { method, cache: 'no-store', headers: { apikey: this.key, 'Content-Type': 'application/json', ...(auth && this.#s ? { Authorization: 'Bearer ' + this.#s.token } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new Error('Sem conexão com o servidor. Verifique a internet e tente de novo.'); }
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch { /* resposta sem JSON */ }
    if (!r.ok) throw this.#error(r.status, j);
    return j;
  }
  #error(status, j) {
    const code = j?.error_code || j?.code || j?.error || '';
    if (code === 'P0001' && j?.message) { const e = new Error(j.message); e.status = status; return e; } // mensagens das funções do banco (schema.sql)
    const m = {
      invalid_credentials: 'E-mail ou senha incorretos.', invalid_grant: 'E-mail ou senha incorretos.',
      email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos e tente de novo.',
      user_already_exists: 'Não foi possível criar a conta. Se você já tem uma, use Entrar.',
      reauthentication_needed: 'Por segurança, saia, entre de novo e repita a operação.',
      weak_password: 'O servidor recusou a senha. Revise a regra de senhas no Supabase.',
    }[code];
    const e = new Error(m || (status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : status === 401 ? 'Sua sessão expirou. Entre de novo.' : `O servidor recusou a operação (código ${status}).`));
    e.status = status; return e;
  }
  #session(j) { this.#s = { token: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; if (j.user) this.uid = j.user.id; }
  async #refresh() { const refresh_token = this.#s.refresh; this.#session(await this.#http('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token }, auth: false })); }
  async signUp(email, authKey) {
    const j = await this.#http('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: { email: normEmail(email), password: authKey }, auth: false });
    if (!j?.access_token) return { session: false };
    this.#session(j); return { session: true };
  }
  async signIn(email, authKey) { this.#session(await this.#http('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: normEmail(email), password: authKey }, auth: false })); }
  async load() { const r = await this.#http('/rest/v1/vaults?select=payload,rev&user_id=eq.' + this.uid); return r[0] || null; }
  async create(payload) { await this.#http('/rest/v1/vaults', { method: 'POST', body: { user_id: this.uid, payload, rev: 1 }, headers: { Prefer: 'return=minimal' } }); return 1; }
  async save(payload, rev) {
    const r = await this.#http(`/rest/v1/vaults?user_id=eq.${this.uid}&rev=eq.${rev}&select=rev`, { method: 'PATCH', body: { payload, rev: rev + 1, updated_at: new Date().toISOString() }, headers: { Prefer: 'return=representation' } });
    if (!r?.length) throw new Conflict();
    return r[0].rev;
  }
  async changeAuth(authKey) { await this.#http('/auth/v1/user', { method: 'PUT', body: { password: authKey } }); }
  async requestRecovery(email) { await this.#http('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: { email: normEmail(email) }, auth: false }); }
  async adoptLink(p) { this.#session({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in') }); const u = await this.#http('/auth/v1/user'); this.uid = u.id; return u.email; }
  /* ---------- Finanças compartilhadas (tabelas group_* do schema.sql) ---------- */
  #rpc(name, body) { return this.#http('/rest/v1/rpc/' + name, { method: 'POST', body }); }
  async createGroup(id, payload) { await this.#rpc('create_group', { p_id: id, p_payload: payload }); }
  async loadGroup(id) { const r = await this.#http(`/rest/v1/group_vaults?select=payload,rev&group_id=eq.${encodeURIComponent(id)}`); return r[0] || null; }
  async saveGroup(id, payload, rev) {
    const r = await this.#http(`/rest/v1/group_vaults?group_id=eq.${encodeURIComponent(id)}&rev=eq.${rev}&select=rev`, { method: 'PATCH', body: { payload, rev: rev + 1, updated_at: new Date().toISOString() }, headers: { Prefer: 'return=representation' } });
    if (!r?.length) { if (!await this.loadGroup(id)) throw new Error('Você não tem mais acesso a este grupo.'); throw new Conflict(); }
    return r[0].rev;
  }
  async createInvite(groupId, hash, sealed) { await this.#http('/rest/v1/group_invites', { method: 'POST', body: { code_hash: hash, group_id: groupId, sealed, created_by: this.uid }, headers: { Prefer: 'return=minimal' } }); }
  async acceptInvite(hash) { return this.#rpc('accept_invite', { p_hash: hash }); }
  async groupPeople(groupId) { return this.#rpc('group_people', { p_group: groupId }); }
  async leaveGroup(groupId) { await this.#rpc('leave_group', { p_group: groupId }); }
  async removeMember(groupId, userId) { await this.#rpc('remove_member', { p_group: groupId, p_user: userId }); }
  async deleteAccount() { await this.#http('/rest/v1/rpc/delete_me', { method: 'POST', body: {} }); this.#s = null; }
  async signOut() { if (this.#s) { try { await this.#http('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* a sessão local é descartada de qualquer forma */ } } this.#s = null; this.uid = null; }
}
export const makeBackend = () => SUPABASE_URL && SUPABASE_ANON_KEY ? new SupabaseBackend(SUPABASE_URL, SUPABASE_ANON_KEY) : new LocalBackend();
