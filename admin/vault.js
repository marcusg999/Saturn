/* ════════════════════════════════════════════════════════════
   Email + password sign-in with no database and no server.

   The site is static and its repository is public, so nothing secret
   can be stored in the clear. What IS stored (admin/vault.json):

     token  — the GitHub write token, AES-256-GCM encrypted under a
              random 256-bit VAULT KEY.
     users  — one entry per login. Each holds that same vault key,
              AES-256-GCM encrypted under a key derived from the
              person's password with PBKDF2-SHA256 (600,000 rounds).
              The email is never stored: entries are found by a
              SHA-256 of the normalised address, and the address is
              bound in as authenticated data so an entry cannot be
              lifted onto another email.

   Envelope design, so that:
     · adding a login never needs anyone else's password, and
     · an expired GitHub token can be replaced by any signed-in
       person without re-creating every login.

   Password reset, still with no server and no email:
     · RECOVERY CODE — each login can hold a second copy of the vault
       key, sealed under a one-time recovery code (100 random bits,
       same PBKDF2 cost). Forgot your password? Email + recovery code
       + new password. The code is used up and a new one is issued.
     · ANOTHER LOGIN — anyone signed in can set a temporary password
       for someone else's login.
     · GITHUB TOKEN — the last resort. Whoever can make a new token for
       the repository already controls it, so a fresh token may start
       a fresh vault (other logins then have to be added again).

   Honest limit: the vault file is public, so its security is the
   strength of the weakest password plus the PBKDF2 cost. Passwords
   are therefore required to be long, and the token should be a
   fine-grained one scoped to this single repository.
   ════════════════════════════════════════════════════════════ */

const te = new TextEncoder(), td = new TextDecoder();
export const ITERATIONS = 600_000;
export const MIN_PASSWORD = 12;

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));

export const normEmail = e => String(e || '').trim().toLowerCase();

export async function emailId(email){
  const h = await crypto.subtle.digest('SHA-256', te.encode('abraxas-vault:' + normEmail(email)));
  return b64(h);
}

async function passwordKey(password, salt, iterations){
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name:'PBKDF2', salt, iterations, hash:'SHA-256' },
    base, { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
}

const aesKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function seal(key, bytes, aad){
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt(
    { name:'AES-GCM', iv, ...(aad ? { additionalData: aad } : {}) }, key, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}
async function open(key, box, aad){
  return new Uint8Array(await crypto.subtle.decrypt(
    { name:'AES-GCM', iv: unb64(box.iv), ...(aad ? { additionalData: aad } : {}) },
    key, unb64(box.ct)));
}

/* wrap the vault key for one person */
export async function makeUser({ label, email, password }, vaultKeyRaw){
  if (String(password).length < MIN_PASSWORD)
    throw new Error(`Passwords must be at least ${MIN_PASSWORD} characters.`);
  const id = await emailId(email);
  const salt = rand(16);
  const kek = await passwordKey(password, salt, ITERATIONS);
  const box = await seal(kek, vaultKeyRaw, te.encode(id));
  return { id, label: String(label || '').slice(0, 40), salt: b64(salt),
           iter: ITERATIONS, ...box, created: new Date().toISOString().slice(0, 10) };
}

/* ── recovery codes ─────────────────────────────────────────
   Crockford base32 (no I, L, O, U), 20 characters = 100 bits,
   shown as XXXXX-XXXXX-XXXXX-XXXXX. Typing is forgiving: case,
   spaces and dashes are ignored, and O/I/L read as 0/1/1. */
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRecoveryCode(){
  const r = rand(20);
  const c = [...r].map(b => B32[b & 31]).join('');
  return c.match(/.{5}/g).join('-');
}
export const normCode = c => String(c || '').toUpperCase().replace(/[\s-]/g, '')
  .replace(/O/g, '0').replace(/[IL]/g, '1');
const recAad = id => te.encode(id + ':recovery');

/* give a login a (new) recovery code; returns the updated entry and the code */
export async function withRecovery(user, vaultKeyRaw){
  const code = newRecoveryCode();
  const salt = rand(16);
  const kek = await passwordKey(normCode(code), salt, ITERATIONS);
  const box = await seal(kek, vaultKeyRaw, recAad(user.id));
  return { user: { ...user, rec: { salt: b64(salt), iter: ITERATIONS, ...box } }, code };
}

/* a new password on an existing entry (keeps its id, name, date and recovery code) */
export async function rewrapUser(user, password, vaultKeyRaw){
  if (String(password).length < MIN_PASSWORD)
    throw new Error(`Passwords must be at least ${MIN_PASSWORD} characters.`);
  const salt = rand(16);
  const kek = await passwordKey(password, salt, ITERATIONS);
  const box = await seal(kek, vaultKeyRaw, te.encode(user.id));
  return { ...user, salt: b64(salt), iter: ITERATIONS, iv: box.iv, ct: box.ct };
}

/* forgot password: email + recovery code → the token and vault key */
export async function recover(vault, email, code){
  const id = await emailId(email);
  const u = (vault?.users || []).find(x => x.id === id);
  const fail = () => { throw new Error('That email and recovery code do not match a login.'); };
  if (!u || !u.rec) fail();
  let vaultKeyRaw;
  try {
    const kek = await passwordKey(normCode(code), unb64(u.rec.salt), u.rec.iter || ITERATIONS);
    vaultKeyRaw = await open(kek, u.rec, recAad(id));
  } catch { fail(); }
  const token = td.decode(await open(await aesKey(vaultKeyRaw), vault.token));
  return { token, vaultKeyRaw, id, user: u };
}

/* first-ever setup: new vault key, token sealed under it, first login */
export async function createVault({ token, label, email, password }){
  const vaultKeyRaw = rand(32);
  const tokenBox = await seal(await aesKey(vaultKeyRaw), te.encode(token));
  const made = await makeUser({ label, email, password }, vaultKeyRaw);
  const { user, code } = await withRecovery(made, vaultKeyRaw);
  return { vault: { v:1, token: tokenBox, users: [user] }, vaultKeyRaw, code };
}

/* sign in: returns the GitHub token and the vault key, or throws */
export async function unlock(vault, email, password){
  const id = await emailId(email);
  const u = (vault?.users || []).find(x => x.id === id);
  // same message whether the email or the password is wrong — no enumeration
  const fail = () => { throw new Error('That email and password do not match a login.'); };
  if (!u) fail();
  let vaultKeyRaw;
  try {
    const kek = await passwordKey(password, unb64(u.salt), u.iter || ITERATIONS);
    vaultKeyRaw = await open(kek, u, te.encode(id));
  } catch { fail(); }
  const token = td.decode(await open(await aesKey(vaultKeyRaw), vault.token));
  return { token, vaultKeyRaw, id };
}

/* replace the GitHub token (e.g. it expired) — every login keeps working */
export async function resealToken(vault, vaultKeyRaw, token){
  return { ...vault, token: await seal(await aesKey(vaultKeyRaw), te.encode(token)) };
}

export const rawToB64 = b64;
export const b64ToRaw = unb64;
