// Envelope de chaves: uma chave aleatória (DEK) cifra os dados; a senha e a chave de recuperação cifram a DEK.
const enc = new TextEncoder(), dec = new TextDecoder();
export const KDF = { name: 'PBKDF2-SHA256', iterations: 600000 };
const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const normEmail = e => String(e || '').trim().toLowerCase();
export function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }
export function unb64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
const random = n => crypto.getRandomValues(new Uint8Array(n));
const aad = (id, purpose) => enc.encode(`prumo|1|${id}|${purpose}`);

async function hkdf(raw, info) {
  const k = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('prumo/' + info) }, k, 256);
}
const aes = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, use);

async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }

async function seal(key, bytes, id, purpose) {
  const iv = random(12);
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(id, purpose) }, key, bytes)) };
}
async function open(key, box, id, purpose) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: aad(id, purpose) }, key, unb64(box.ct)));
}

/** Uma derivação lenta gera duas chaves independentes: a que autentica no servidor e a que abre o cofre. */
export async function deriveFromPassword(email, password) {
  const salt = await crypto.subtle.digest('SHA-256', enc.encode('prumo:v1:' + normEmail(email)));
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const root = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KDF.iterations }, base, 256);
  return { auth: b64(await hkdf(root, 'auth')), kek: await aes(await hkdf(root, 'kek'), ['encrypt', 'decrypt']) };
}

export function newRecoveryKey() {
  const bytes = random(20); let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  return bits.match(/.{5}/g).map(x => ALPH[parseInt(x, 2)]).join('').match(/.{4}/g).join('-');
}
async function recoveryKek(text) {
  const clean = String(text).toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^0-9A-Z]/g, '');
  if (clean.length !== 32 || [...clean].some(c => !ALPH.includes(c))) throw new Error('A chave de recuperação tem 32 caracteres. Confira se copiou inteira.');
  return aes(await hkdf(enc.encode(clean), 'recovery'), ['encrypt', 'decrypt']);
}

export async function createEnvelope(id, kek, recoveryKey) {
  const raw = random(32);
  const env = { v: 1, kdf: KDF, pwd: await seal(kek, raw, id, 'pwd'), rec: await seal(await recoveryKek(recoveryKey), raw, id, 'rec') };
  const dek = await aes(raw, ['encrypt', 'decrypt']); raw.fill(0);
  return { env, dek };
}
async function rawFromPassword(env, id, kek) {
  // pwdPrev existe só enquanto uma troca de senha não foi concluída no servidor.
  for (const box of [env.pwd, env.pwdPrev]) if (box) { try { return await open(kek, box, id, 'pwd'); } catch { /* tenta o próximo */ } }
  throw new Error('E-mail ou senha incorretos.');
}
export async function unlockWithPassword(env, id, kek) { return aes(await rawFromPassword(env, id, kek), ['encrypt', 'decrypt']); }

/** Refaz o envelope da senha. `by` é {kek} (senha atual) ou {recovery} (chave de recuperação). */
export async function rewrap(env, id, by, newKek, newRecovery) {
  let raw;
  if (by.kek) raw = await rawFromPassword(env, id, by.kek);
  else { const k = await recoveryKek(by.recovery); try { raw = await open(k, env.rec, id, 'rec'); } catch { throw new Error('Chave de recuperação incorreta.'); } }
  const out = { ...env };
  if (newKek) { out.pwdPrev = env.pwd; out.pwd = await seal(newKek, raw, id, 'pwd'); }
  if (newRecovery) out.rec = await seal(await recoveryKek(newRecovery), raw, id, 'rec');
  return { env: out, dek: await aes(raw, ['encrypt', 'decrypt']) };
}

export async function sealState(dek, id, state) { return seal(dek, await pipe(enc.encode(JSON.stringify(state)), new CompressionStream('gzip')), id, 'data'); }
export async function openState(dek, id, box) { return JSON.parse(dec.decode(await pipe(await open(dek, box, id, 'data'), new DecompressionStream('gzip')))); }
