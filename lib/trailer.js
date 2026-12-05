/* ════════════════════════════════════════════════════════════
   Trailer player.
   A trailer source can be a YouTube link, a Vimeo link (unlisted
   ones included), or a video file in the site (an uploaded MP4).
   With no source the slot is a placeholder still and nothing opens,
   so there is never a dead click.
   ════════════════════════════════════════════════════════════ */

export function parseTrailer(src){
  const s = String(src || '').trim();
  if (!s) return null;
  let m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { kind: 'youtube',
    url: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1&playsinline=1` };
  m = s.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([\da-f]+))?/);
  if (m) return { kind: 'vimeo',
    url: `https://player.vimeo.com/video/${m[1]}?autoplay=1&title=0&byline=0&portrait=0${m[2] ? `&h=${m[2]}` : ''}` };
  if (/\.(mp4|webm|m4v|mov)(\?|#|$)/i.test(s)) return { kind: 'file', url: s };
  return null;   // not something we know how to play: treat as no trailer
}

let dialog, lastFocus;

function build(){
  dialog = document.createElement('dialog');
  dialog.className = 'tr';
  dialog.setAttribute('aria-label', 'Trailer');
  dialog.innerHTML = `
    <div class="tr__frame">
      <div class="tr__stage"></div>
      <div class="tr__bar"><span class="tr__title"></span>
        <button class="tr__close" type="button" aria-label="Close trailer">Close ✕</button></div>
    </div>`;
  document.body.appendChild(dialog);
  dialog.querySelector('.tr__close').onclick = closeTrailer;
  dialog.addEventListener('click', e => { if (e.target === dialog) closeTrailer(); });
  dialog.addEventListener('close', teardown);
}

function teardown(){
  // removing the player is what actually stops the sound
  dialog.querySelector('.tr__stage').innerHTML = '';
  document.documentElement.classList.remove('tr-open');
  lastFocus?.focus?.();
}

export function openTrailer({ src, title = '', poster = '' }){
  const t = parseTrailer(src);
  if (!t) return false;
  if (!dialog) build();
  lastFocus = document.activeElement;
  const stage = dialog.querySelector('.tr__stage');
  dialog.querySelector('.tr__title').textContent = title;
  if (t.kind === 'file'){
    const v = document.createElement('video');
    v.src = t.url; v.controls = true; v.autoplay = true; v.playsInline = true;
    if (poster) v.poster = poster;
    stage.appendChild(v);
  } else {
    const f = document.createElement('iframe');
    f.src = t.url;
    f.title = title ? `${title} — trailer` : 'Trailer';
    f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    stage.appendChild(f);
  }
  document.documentElement.classList.add('tr-open');
  dialog.showModal();
  dialog.querySelector('.tr__close').focus();
  return true;
}

export function closeTrailer(){ if (dialog?.open) dialog.close(); }

/* the button or badge that sits on a still */
export function trailerControl(project, esc){
  const has = !!parseTrailer(project?.trailer?.src);
  return has
    ? `<button class="tr-play" type="button" data-trailer="${esc(project._key)}" aria-label="Play trailer: ${esc(project.title)}">
         <span class="tr-play__disc" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>
         <span class="tr-play__label">Play trailer</span></button>`
    : `<span class="tr-soon">${esc(project?.trailer?.comingSoon || 'Trailer coming soon')}</span>`;
}
