/* ════════════════════════════════════════════════════════════
   Editor — email + password, no database.
   Content lives as JSON in the repository; this page commits it
   through the GitHub Contents API using a token unlocked from the
   encrypted vault (see vault.js).
   ════════════════════════════════════════════════════════════ */

import CFG from './config.js';
import * as V from './vault.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const path = p => (CFG.base ? `${CFG.base}/` : '') + p;
const SESSION = `editor:${CFG.repo.repo}:${CFG.base}`;

let TOKEN = '', VAULT_KEY = null, MY_ID = '';
let VAULT = null, VAULT_SHA = null;
const FILES = {};                       // name → { data, sha, dirty }

document.title = `${CFG.siteName} — Editor`;
$('#siteName').textContent = CFG.siteName;
document.querySelectorAll('.repoName').forEach(n => { n.textContent = `${CFG.repo.owner}/${CFG.repo.repo}`; });

/* ── toast ────────────────────────────────────────────────── */
let toastT;
function toast(msg, kind = ''){
  const t = $('#toast');
  t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, kind === 'err' ? 9000 : 4500);
}

/* ── base64 that survives em dashes and binary files ─────── */
function bytesToB64(bytes){
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const textToB64 = t => bytesToB64(new TextEncoder().encode(t));
const b64ToText = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));

/* ── GitHub ───────────────────────────────────────────────── */
async function gh(apiPath, opts = {}){
  // no trailing slash: GitHub answers /repos/owner/name/ with an error, not the repository
  const url = `https://api.github.com/repos/${CFG.repo.owner}/${CFG.repo.repo}${apiPath ? '/' + apiPath : ''}`;
  let res;
  try { res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {})
    }
  }); }
  catch { const e = new Error('Could not reach GitHub — check the connection and try again.'); e.status = 0; throw e; }
  if (!res.ok){
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch {}
    const e = new Error(`${res.status}${msg ? ` — ${msg}` : ''}`);
    e.status = res.status;
    throw e;
  }
  return res.status === 204 ? null : res.json();
}

async function readFile(p){
  try {
    const r = await gh(`contents/${p}?ref=${CFG.repo.branch}`);
    return { text: b64ToText(r.content), sha: r.sha };
  } catch (e) {
    if (e.status === 404) return { text: null, sha: null };
    throw e;
  }
}
async function writeFile(p, b64content, sha, message){
  const r = await gh(`contents/${p}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: b64content, branch: CFG.repo.branch, ...(sha ? { sha } : {}) })
  });
  return r.content.sha;        // keep it, or the next save of this file 409s
}

/* a plain-English reason a token didn't work, with GitHub's own words */
function tokenProblem(e){
  const repo = `${CFG.repo.owner}/${CFG.repo.repo}`;
  if (e.status === 401) return `GitHub says that token is not valid (${e.message}). Check it was copied whole — it starts with github_pat_ — and has not expired.`;
  if (e.status === 403 || e.status === 404) return `That token works, but it cannot see ${repo} (${e.message}). Under “Repository access” choose ${repo}, with Contents: Read and write.`;
  if (e.status === 0) return e.message;
  return `GitHub refused that token (${e.message}). It needs Contents: Read and write on ${repo}.`;
}

/* ── the vault file ───────────────────────────────────────── */
async function loadPublicVault(){
  try {
    const r = await fetch(`vault.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const v = await r.json();
    return v && Array.isArray(v.users) && v.users.length ? v : null;
  } catch { return null; }
}
async function saveVault(v, message){
  VAULT_SHA = await writeFile(path('admin/vault.json'), textToB64(JSON.stringify(v, null, 2) + '\n'), VAULT_SHA, message);
  VAULT = v;
}

/* ── session (tab-only: closing the tab signs you out) ───── */
function remember(){
  sessionStorage.setItem(SESSION, JSON.stringify({ t: TOKEN, k: V.rawToB64(VAULT_KEY), id: MY_ID }));
}
function restore(){
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
    if (!s) return false;
    TOKEN = s.t; VAULT_KEY = V.b64ToRaw(s.k); MY_ID = s.id;
    return true;
  } catch { return false; }
}

/* ── gates ────────────────────────────────────────────────── */
function show(id){
  for (const g of ['#gateSignIn', '#gateSetup', '#gateReset', '#editor']) $(g).hidden = g !== id;
  $('#signOut').hidden = id !== '#editor';
}
/* ── the recovery code, shown exactly once ─────────────────── */
function showCode(code, who = '', title = 'Your recovery code'){
  return new Promise(resolve => {
    const d = $('#codeDlg');
    $('#codeTitle').textContent = title;
    $('#codeWho').textContent = who;
    $('#codeText').textContent = code;
    $('#codeAck').checked = false; $('#codeDone').disabled = true;
    $('#codeAck').onchange = () => { $('#codeDone').disabled = !$('#codeAck').checked; };
    $('#codeCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(code); toast('Copied.', 'ok'); }
      catch { toast('Copy did not work here — select the code and copy it by hand.', 'err'); }
    };
    $('#codeSave').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([
        `${CFG.siteName} editor — recovery code\n${who ? who + '\n' : ''}\n${code}\n\n` +
        `Use it at ${location.href.split('#')[0]} → "Forgot your password?".\nIt works once; a new one is issued when it is used.\n`
      ], { type: 'text/plain' }));
      a.download = `${CFG.siteName.replace(/\W+/g, '-').toLowerCase()}-recovery-code.txt`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    d.oncancel = e => e.preventDefault();          // Esc can't skip it
    $('#codeDone').onclick = () => { d.close(); $('#codeText').textContent = ''; resolve(); };
    d.showModal();
  });
}

const busy = (btn, on, label) => { btn.disabled = on; if (label) btn.textContent = label; };
const err = (sel, msg) => { const e = $(sel); e.textContent = msg; e.hidden = !msg; };

$('#signInForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const btn = $('#siBtn'); err('#siErr', '');
  busy(btn, true, 'Unlocking…');
  try {
    const vault = await loadPublicVault();
    if (!vault) throw new Error('No logins have been set up for this site yet.');
    const r = await V.unlock(vault, $('#siEmail').value, $('#siPass').value);
    TOKEN = r.token; VAULT_KEY = r.vaultKeyRaw; MY_ID = r.id;
    try { await gh(''); }
    catch (e) {
      if (e.status === 401) throw new Error('Signed in, but the saved GitHub token has expired or been revoked. Ask whoever set up the editor to generate a new one, then use Logins → Replace GitHub token.');
      throw e;
    }
    remember();
    await startEditor();
    if (!vault.users.find(u => u.id === MY_ID)?.rec)
      toast('Tip: make a recovery code under Logins, so a forgotten password can be reset.');
  } catch (e) {
    err('#siErr', e.message);
  } finally {
    busy(btn, false, 'Sign in');
  }
});

$('#setupForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const btn = $('#suBtn'); err('#suErr', '');
  const p1 = $('#suPass').value, p2 = $('#suPass2').value;
  if (p1 !== p2) return err('#suErr', 'The two passwords do not match.');
  if (p1.length < V.MIN_PASSWORD) return err('#suErr', `Passwords must be at least ${V.MIN_PASSWORD} characters.`);
  busy(btn, true, 'Checking token…');
  try {
    TOKEN = $('#suToken').value.trim();
    try { await gh(''); }
    catch (e) { throw new Error(tokenProblem(e)); }
    // refuse to overwrite a vault someone else created in the meantime
    const existing = await readFile(path('admin/vault.json'));
    if (existing.text && JSON.parse(existing.text).users?.length)
      throw new Error('A login already exists. Reload the page and sign in instead.');
    VAULT_SHA = existing.sha;
    busy(btn, true, 'Encrypting…');
    const { vault, vaultKeyRaw, code } = await V.createVault({
      token: TOKEN, label: $('#suLabel').value, email: $('#suEmail').value, password: p1
    });
    await saveVault(vault, 'Editor: create first login');
    VAULT_KEY = vaultKeyRaw; MY_ID = vault.users[0].id;
    remember();
    await showCode(code, 'This resets your password if you ever forget it.');
    toast('Login created. It works on the live site in about a minute.', 'ok');
    await startEditor();
  } catch (e) {
    TOKEN = '';
    err('#suErr', e.message);
  } finally {
    busy(btn, false, 'Create login');
  }
});

/* ── forgot password ──────────────────────────────────────── */
$('#forgotBtn').onclick = () => { $('#rcEmail').value = $('#siEmail').value; show('#gateReset'); $('#rcEmail').focus(); };
$('#backBtn').onclick = () => show('#gateSignIn');

$('#recForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const btn = $('#rcBtn'); err('#rcErr', '');
  const p1 = $('#rcPass').value, p2 = $('#rcPass2').value;
  if (p1 !== p2) return err('#rcErr', 'The two passwords do not match.');
  if (p1.length < V.MIN_PASSWORD) return err('#rcErr', `Passwords must be at least ${V.MIN_PASSWORD} characters.`);
  busy(btn, true, 'Checking the code…');
  try {
    const pub = await loadPublicVault();
    if (!pub) throw new Error('No logins have been set up for this site yet.');
    const r = await V.recover(pub, $('#rcEmail').value, $('#rcCode').value);
    TOKEN = r.token; VAULT_KEY = r.vaultKeyRaw; MY_ID = r.id;
    try { await gh(''); }
    catch (e) {
      if (e.status === 401) throw new Error('The code is right, but the saved GitHub token has expired. Use “No recovery code?” below with a new token.');
      throw e;
    }
    busy(btn, true, 'Saving…');
    // work from the repository's copy, not a possibly stale public one
    const vf = await readFile(path('admin/vault.json'));
    const live = JSON.parse(vf.text); VAULT_SHA = vf.sha;
    const me = live.users.find(u => u.id === MY_ID);
    if (!me || !me.rec || me.rec.ct !== r.user.rec.ct) throw new Error('That recovery code has already been used. Use your newest one.');
    const fresh = await V.rewrapUser(me, p1, VAULT_KEY);
    const { user, code } = await V.withRecovery(fresh, VAULT_KEY);
    await saveVault({ ...live, users: live.users.map(u => u.id === MY_ID ? user : u) }, 'Editor: reset a password');
    remember();
    $('#recForm').reset();
    await showCode(code, 'Your old code is used up. This new one replaces it.', 'Password reset — your new recovery code');
    await startEditor();
    toast('Password reset. Use the new one from now on (live in about a minute).', 'ok');
  } catch (e) {
    TOKEN = ''; VAULT_KEY = null; MY_ID = '';
    err('#rcErr', e.message);
  } finally {
    busy(btn, false, 'Reset password');
  }
});

$('#tokForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const btn = $('#tkBtn'); err('#tkErr', '');
  const p1 = $('#tkPass').value, p2 = $('#tkPass2').value;
  if (p1 !== p2) return err('#tkErr', 'The two passwords do not match.');
  if (p1.length < V.MIN_PASSWORD) return err('#tkErr', `Passwords must be at least ${V.MIN_PASSWORD} characters.`);
  busy(btn, true, 'Checking token…');
  try {
    TOKEN = $('#tkToken').value.trim();
    let repo;
    try { repo = await gh(''); }
    catch (e) { throw new Error(tokenProblem(e)); }
    if (repo?.permissions && repo.permissions.push === false)
      throw new Error('That token can read the repository but not write to it. It needs Contents: Read and write.');
    const vf = await readFile(path('admin/vault.json'));
    VAULT_SHA = vf.sha;
    const others = vf.text ? (JSON.parse(vf.text).users || []).length : 0;
    if (others && !confirm(`This replaces all ${others} existing login${others > 1 ? 's' : ''} with this one. Continue?`)) throw new Error('Cancelled. Nothing was changed.');
    busy(btn, true, 'Encrypting…');
    const { vault, vaultKeyRaw, code } = await V.createVault({
      token: TOKEN, label: $('#tkLabel').value, email: $('#tkEmail').value, password: p1
    });
    await saveVault(vault, 'Editor: start the logins over with a new token');
    VAULT_KEY = vaultKeyRaw; MY_ID = vault.users[0].id;
    remember();
    $('#tokForm').reset();
    await showCode(code, 'This resets your password if you ever forget it.');
    await startEditor();
    toast('Done. You are the only login now; add the others under Logins.', 'ok');
  } catch (e) {
    TOKEN = '';
    err('#tkErr', e.message);
  } finally {
    busy(btn, false, 'Start the logins over');
  }
});

$('#signOut').onclick = () => { sessionStorage.removeItem(SESSION); location.reload(); };

/* ── generic form: every field in the JSON becomes editable ── */
const LABEL = k => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());
const LONG = /body|statement|paragraph|logline|blurb|note|description|quote|headline|about/i;
const MEDIA_KEY = /^(still|poster|image|src|video|file)$/i;
const blank = v => Array.isArray(v) ? [] : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k.startsWith('_') ? x : blank(x)]))
  : typeof v === 'boolean' ? false : '';

function markDirty(name){
  FILES[name].dirty = true;
  document.querySelector(`[data-save="${name}"]`)?.classList.add('is-dirty');
}

function field(obj, key, file, ctx = ''){
  const v = obj[key];
  if (key.startsWith('_')) return el('p', 'f__note', String(v));   // read-only guidance
  const row = el('div', 'f');
  const lab = el('label', 'f__label', LABEL(key));
  row.appendChild(lab);

  if (typeof v === 'boolean'){
    row.classList.add('f--toggle');
    const t = el('input'); t.type = 'checkbox'; t.checked = v;
    t.onchange = () => { obj[key] = t.checked; markDirty(file); };
    lab.prepend(t);
    return row;
  }
  if (typeof v === 'string' || typeof v === 'number'){
    const long = LONG.test(key) || String(v).length > 90;
    const inp = long ? el('textarea') : el('input');
    if (long) inp.rows = Math.min(12, Math.max(3, Math.ceil(String(v).length / 70)));
    inp.value = v;
    inp.oninput = () => { obj[key] = typeof v === 'number' ? Number(inp.value) : inp.value; markDirty(file); refreshPreview(); };
    row.appendChild(inp);

    let refreshPreview = () => {};
    if (MEDIA_KEY.test(key)){
      const isTrailer = /trailer/i.test(ctx) && key === 'src';
      const tools = el('div', 'media');
      const prev = el('div', 'media__prev');
      refreshPreview = () => {
        prev.innerHTML = '';
        const val = String(obj[key] || '');
        if (!val) { prev.textContent = isTrailer ? 'No trailer yet — the site shows “Trailer coming soon”.' : 'No file'; return; }
        if (/\.(webp|jpe?g|png|gif|avif)$/i.test(val)){
          const img = el('img'); img.src = /^https?:/.test(val) ? val : `../${val}`; img.alt = ''; prev.appendChild(img);
        } else prev.textContent = /youtu|vimeo/.test(val) ? `Linked: ${val}` : `File: ${val}`;
      };
      refreshPreview();
      const up = el('label', 'btn btn--ghost btn--sm', isTrailer ? 'Upload MP4…' : 'Upload image…');
      const fileIn = el('input'); fileIn.type = 'file'; fileIn.hidden = true;
      fileIn.accept = isTrailer ? 'video/mp4,video/webm' : 'image/*';
      up.appendChild(fileIn);
      fileIn.onchange = async () => {
        const f = fileIn.files[0]; if (!f) return;
        const rel = await upload(f, up);
        if (rel){ obj[key] = rel; inp.value = rel; markDirty(file); refreshPreview(); }
        fileIn.value = '';
      };
      tools.append(up, prev);
      if (isTrailer) row.appendChild(el('p', 'f__hint',
        'Paste a YouTube or Vimeo link (unlisted works), or upload an MP4 under ' + CFG.maxUploadMB +
        ' MB. Links are better for long or high-resolution trailers.'));
      row.appendChild(tools);
    }
    return row;
  }
  if (Array.isArray(v)){ row.appendChild(list(v, file, key)); return row; }
  if (v && typeof v === 'object'){
    const box = el('div', 'nest');
    Object.keys(v).forEach(k => box.appendChild(field(v, k, file, `${ctx}.${key}`)));
    row.appendChild(box);
    return row;
  }
  return row;
}

function list(arr, file, key){
  const box = el('div', 'arr');
  const proto = arr[0];
  const draw = () => {
    box.innerHTML = '';
    arr.forEach((item, i) => {
      const card = el('div', 'arr__item');
      const head = el('div', 'arr__head');
      const title = item && typeof item === 'object'
        ? (item.title || item.label || item.kind || item.name || `Item ${i + 1}`) : `Item ${i + 1}`;
      head.appendChild(el('b', '', String(title)));
      const up = el('button', 'mini', '↑'), dn = el('button', 'mini', '↓'), rm = el('button', 'mini mini--del', 'Delete');
      up.type = dn.type = rm.type = 'button';
      up.onclick = () => { if (i){ [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(file); draw(); } };
      dn.onclick = () => { if (i < arr.length - 1){ [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(file); draw(); } };
      rm.onclick = () => { if (confirm(`Delete “${title}”?`)){ arr.splice(i, 1); markDirty(file); draw(); } };
      head.append(up, dn, rm);
      card.appendChild(head);
      if (item && typeof item === 'object')
        Object.keys(item).forEach(k => card.appendChild(field(item, k, file, key)));
      else {
        const ta = el('textarea'); ta.rows = 3; ta.value = item;
        ta.oninput = () => { arr[i] = ta.value; markDirty(file); };
        card.appendChild(ta);
      }
      box.appendChild(card);
    });
    const add = el('button', 'btn btn--ghost btn--sm', `+ Add ${LABEL(key).replace(/s$/, '').toLowerCase()}`);
    add.type = 'button';
    add.onclick = () => { arr.push(proto === undefined ? '' : blank(proto)); markDirty(file); draw(); };
    box.appendChild(add);
  };
  draw();
  return box;
}

/* ── uploads go into the repo, next to the site ──────────── */
async function upload(file, btn){
  const mb = file.size / 1048576;
  if (mb > CFG.maxUploadMB){
    toast(`That file is ${mb.toFixed(0)} MB. Uploads are capped at ${CFG.maxUploadMB} MB — use a YouTube or Vimeo link for it instead.`, 'err');
    return null;
  }
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/-+/g, '-');
  const name = `${Date.now().toString(36)}-${safe}`;
  const rel = `${CFG.uploadsDir}/${name}`;
  const label = btn.firstChild.textContent;
  btn.firstChild.textContent = `Uploading ${mb.toFixed(1)} MB…`;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await writeFile(path(rel), bytesToB64(bytes), null, `Editor: upload ${name}`);
    toast('Uploaded. Publish this section to put it on the site.', 'ok');
    return rel;
  } catch (e) {
    toast(`Upload failed — ${e.message}`, 'err');
    return null;
  } finally {
    btn.firstChild.textContent = label;
  }
}

/* ── panels ───────────────────────────────────────────────── */
function panel(id, label, help, body, saveName){
  const tab = el('button', 'tab', label); tab.type = 'button'; tab.dataset.tab = id;
  $('#tabs').appendChild(tab);
  const p = el('section', 'panel'); p.id = `panel-${id}`;
  const head = el('div', 'panel__head');
  const t = el('div'); t.append(el('h2', '', label), el('p', 'muted', help));
  head.appendChild(t);
  if (saveName){
    const b = el('button', 'btn btn--save', 'Publish'); b.type = 'button'; b.dataset.save = saveName;
    b.onclick = () => publish(saveName, b);
    head.appendChild(b);
  }
  p.append(head, body);
  $('#panels').appendChild(p);
  tab.onclick = () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('is-on', x === tab));
    document.querySelectorAll('.panel').forEach(x => x.classList.toggle('is-on', x === p));
  };
}

function contentForm(name){
  const host = el('div', 'formtree');
  const d = FILES[name].data;
  Object.keys(d).forEach(section => {
    const g = el('section', 'group');
    g.appendChild(el('h3', 'group__title', LABEL(section)));
    const inner = el('div', 'group__body');
    const val = d[section];
    if (val && typeof val === 'object' && !Array.isArray(val))
      Object.keys(val).forEach(k => inner.appendChild(field(val, k, name, section)));
    else inner.appendChild(field(d, section, name, section));
    g.appendChild(inner);
    host.appendChild(g);
  });
  return host;
}

async function publish(name, btn){
  const label = btn.textContent;
  busy(btn, true, 'Publishing…');
  try {
    const f = FILES[name];
    f.sha = await writeFile(path(`content/${name}.json`), textToB64(JSON.stringify(f.data, null, 2) + '\n'),
                            f.sha, `Content: update ${name}.json via editor`);
    f.dirty = false;
    btn.classList.remove('is-dirty');
    toast('Published. The live site updates in about a minute.', 'ok');
  } catch (e) {
    toast(e.status === 409
      ? 'Someone else saved this section since you opened it. Reload to get their changes, then edit again.'
      : `Could not publish — ${e.message}`, 'err');
  } finally {
    busy(btn, false, label);
  }
}

function loginsPanel(){
  const host = el('div');

  const listBox = el('div', 'logins');
  const draw = () => {
    listBox.innerHTML = '';
    VAULT.users.forEach(u => {
      const row = el('div', 'login');
      row.append(el('b', '', u.label || 'Unnamed'),
        el('span', 'muted', `added ${u.created || '—'}${u.id === MY_ID ? ' · you' : ''}${u.rec ? '' : ' · no recovery code'}`));
      if (u.id !== MY_ID){
        const acts = el('span', 'login__actions');
        const rs = el('button', 'mini', 'Reset password'); rs.type = 'button';
        rs.onclick = () => {
          if (row.querySelector('.login__form')) return row.querySelector('.login__form').remove();
          const f = el('form', 'login__form'); f.autocomplete = 'off';
          const a = el('input'); a.type = 'password'; a.placeholder = `Temporary password (${V.MIN_PASSWORD}+)`; a.autocomplete = 'new-password'; a.required = true;
          const b = el('input'); b.type = 'password'; b.placeholder = 'Confirm'; b.autocomplete = 'new-password'; b.required = true;
          const go = el('button', 'btn btn--sm', 'Set password'); go.type = 'submit';
          f.append(a, b, go);
          f.onsubmit = async e => {
            e.preventDefault();
            if (a.value !== b.value) return toast('The two passwords do not match.', 'err');
            busy(go, true, 'Saving…');
            try {
              const nu = await V.rewrapUser(u, a.value, VAULT_KEY);
              await saveVault({ ...VAULT, users: VAULT.users.map(x => x.id === u.id ? nu : x) }, 'Editor: reset a password');
              toast(`Temporary password set for ${u.label || 'that login'}. Tell them to change it after signing in.`, 'ok');
              draw();
            } catch (x) { toast(x.message, 'err'); busy(go, false, 'Set password'); }
          };
          row.appendChild(f); a.focus();
        };
        acts.appendChild(rs);
        row.appendChild(acts);
        const rm = el('button', 'mini mini--del', 'Remove'); rm.type = 'button';
        rm.onclick = async () => {
          if (!confirm(`Remove the login for ${u.label || 'this person'}? They will no longer be able to sign in.`)) return;
          try {
            await saveVault({ ...VAULT, users: VAULT.users.filter(x => x.id !== u.id) }, 'Editor: remove a login');
            toast('Login removed.', 'ok'); draw();
          } catch (e) { toast(`Could not remove — ${e.message}`, 'err'); }
        };
        acts.appendChild(rm);
      }
      listBox.appendChild(row);
    });
  };
  draw();

  const g1 = el('section', 'group'); g1.appendChild(el('h3', 'group__title', 'Who can sign in'));
  const b1 = el('div', 'group__body'); b1.appendChild(listBox); g1.appendChild(b1);

  const mkForm = (title, fields, cta, onSubmit) => {
    const g = el('section', 'group'); g.appendChild(el('h3', 'group__title', title));
    const f = el('form', 'group__body'); f.autocomplete = 'off';
    const inputs = {};
    fields.forEach(([key, lab, type, hint]) => {
      const l = el('label', 'field'); const s = el('span', '', lab);
      if (hint) s.appendChild(el('i', 'hint', ` ${hint}`));
      const i = el('input'); i.type = type; i.required = true; i.autocomplete = type === 'password' ? 'new-password' : 'off';
      l.append(s, i); f.appendChild(l); inputs[key] = i;
    });
    const btn = el('button', 'btn', cta); btn.type = 'submit'; f.appendChild(btn);
    f.onsubmit = async e => {
      e.preventDefault(); busy(btn, true, 'Working…');
      try { await onSubmit(inputs); f.reset(); }
      catch (x) { toast(x.message, 'err'); }
      finally { busy(btn, false, cta); }
    };
    g.appendChild(f);
    return g;
  };

  const addUser = mkForm('Add a login', [
    ['label', 'Name', 'text'], ['email', 'Email', 'email'],
    ['pass', 'Password', 'password', `at least ${V.MIN_PASSWORD} characters`], ['pass2', 'Confirm password', 'password']
  ], 'Add login', async i => {
    if (i.pass.value !== i.pass2.value) throw new Error('The two passwords do not match.');
    const id = await V.emailId(i.email.value);
    if (VAULT.users.some(u => u.id === id)) throw new Error('That email already has a login.');
    const made = await V.makeUser({ label: i.label.value, email: i.email.value, password: i.pass.value }, VAULT_KEY);
    const { user: u, code } = await V.withRecovery(made, VAULT_KEY);
    await saveVault({ ...VAULT, users: [...VAULT.users, u] }, 'Editor: add a login');
    draw();
    await showCode(code, `For ${u.label}: pass this on with their password. It resets their password if they forget it.`, `Recovery code for ${u.label}`);
    toast(`Login added for ${u.label}. It works on the live site in about a minute.`, 'ok');
  });

  const changePw = mkForm('Change my password', [
    ['email', 'My email', 'email'],
    ['pass', 'New password', 'password', `at least ${V.MIN_PASSWORD} characters`], ['pass2', 'Confirm new password', 'password']
  ], 'Change password', async i => {
    if (i.pass.value !== i.pass2.value) throw new Error('The two passwords do not match.');
    const id = await V.emailId(i.email.value);
    if (id !== MY_ID) throw new Error('That is not the email you signed in with.');
    const me = VAULT.users.find(u => u.id === MY_ID);
    const fresh = await V.rewrapUser(me, i.pass.value, VAULT_KEY);   // keeps the recovery code
    await saveVault({ ...VAULT, users: VAULT.users.map(u => u.id === MY_ID ? fresh : u) }, 'Editor: change a password');
    toast('Password changed.', 'ok');
  });

  const rotate = mkForm('Replace GitHub token', [
    ['token', 'New GitHub token', 'password', 'when the old one expires — everyone keeps their password']
  ], 'Replace token', async i => {
    const old = TOKEN;
    TOKEN = i.token.value.trim();
    try { await gh(''); } catch (e) { TOKEN = old; throw new Error(tokenProblem(e)); }
    await saveVault(await V.resealToken(VAULT, VAULT_KEY, TOKEN), 'Editor: replace GitHub token');
    remember();
    toast('Token replaced. Every login keeps working.', 'ok');
  });

  const recG = el('section', 'group'); recG.appendChild(el('h3', 'group__title', 'My recovery code'));
  const recB = el('div', 'group__body');
  const meNow = () => VAULT.users.find(u => u.id === MY_ID);
  const recNote = el('p', 'muted');
  const paintRec = () => {
    recNote.textContent = meNow()?.rec
      ? 'You have a recovery code. Making a new one cancels the old one.'
      : 'You have no recovery code yet. Without one, a forgotten password needs another login or a new GitHub token to fix.';
    recNote.className = meNow()?.rec ? 'muted' : 'nudge';
  };
  paintRec();
  const recBtn = el('button', 'btn', 'Make a new recovery code'); recBtn.type = 'button';
  recBtn.style.marginTop = '1rem';
  recBtn.onclick = async () => {
    if (meNow()?.rec && !confirm('Make a new recovery code? The old one will stop working.')) return;
    busy(recBtn, true, 'Working…');
    try {
      const { user, code } = await V.withRecovery(meNow(), VAULT_KEY);
      await saveVault({ ...VAULT, users: VAULT.users.map(u => u.id === MY_ID ? user : u) }, 'Editor: new recovery code');
      paintRec(); draw();
      await showCode(code, 'This replaces any code you had before.');
    } catch (x) { toast(x.message, 'err'); }
    finally { busy(recBtn, false, 'Make a new recovery code'); }
  };
  recB.append(recNote, recBtn); recG.appendChild(recB);

  host.append(g1, recG, addUser, changePw, rotate);
  return host;
}

/* ── boot ─────────────────────────────────────────────────── */
async function startEditor(){
  show('#editor');
  $('#tabs').innerHTML = ''; $('#panels').innerHTML = '';
  try {
    const vf = await readFile(path('admin/vault.json'));
    VAULT = JSON.parse(vf.text); VAULT_SHA = vf.sha;
    for (const f of CFG.files){
      const r = await readFile(path(`content/${f.name}.json`));
      FILES[f.name] = { data: JSON.parse(r.text), sha: r.sha, dirty: false };
    }
  } catch (e) {
    if (e.status === 401){ sessionStorage.removeItem(SESSION); location.reload(); return; }
    toast(`Could not load the site’s content — ${e.message}`, 'err');
    return;
  }
  CFG.files.forEach(f => panel(f.name, f.label, f.help, contentForm(f.name), f.name));
  panel('logins', 'Logins', 'Who can sign in to this editor. Nothing here is stored in plain text.', loginsPanel(), null);
  document.querySelector('.tab')?.click();
}

addEventListener('beforeunload', e => {
  if (Object.values(FILES).some(f => f.dirty)){ e.preventDefault(); e.returnValue = ''; }
});

(async () => {
  if (restore()){ try { await startEditor(); return; } catch {} }
  show((await loadPublicVault()) ? '#gateSignIn' : '#gateSetup');
})();
