/* ────────────────────────────────────────────────────────────
   A deliberately small markdown renderer.

   Content is authored by a trusted editor, but it still arrives over
   the network as JSON, so every string is HTML-escaped BEFORE any
   formatting is applied. Markup can only ever come from the patterns
   below — never from the content itself.
   ──────────────────────────────────────────────────────────── */

export function esc(s = ''){
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* inline: **bold**, *italic*, `code`, [text](url) */
export function inline(s = ''){
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  // only http(s) and mailto survive — no javascript: or data: hrefs
  out = out.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return out;
}

/* block: paragraphs, ## headings, > quotes, - lists, --- rules */
export function markdown(src = ''){
  const blocks = String(src).replace(/\r\n/g, '\n').split(/\n{2,}/);
  return blocks.map(b => {
    const t = b.trim();
    if (!t) return '';
    if (/^---+$/.test(t)) return '<hr>';
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const n = h[1].length + 1; return `<h${n}>${inline(h[2])}</h${n}>`; }
    if (/^>\s/.test(t))
      return `<blockquote>${inline(t.replace(/^>\s?/gm, ''))}</blockquote>`;
    if (/^[-*]\s/.test(t))
      return `<ul>${t.split('\n').map(li =>
        `<li>${inline(li.replace(/^[-*]\s?/, ''))}</li>`).join('')}</ul>`;
    if (/^\d+\.\s/.test(t))
      return `<ol>${t.split('\n').map(li =>
        `<li>${inline(li.replace(/^\d+\.\s?/, ''))}</li>`).join('')}</ol>`;
    return `<p>${inline(t).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');
}

/* 2026-08-12 → 12 August 2026, without dragging in a date library */
export function longDate(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  const MONTHS = ['January','February','March','April','May','June','July',
                  'August','September','October','November','December'];
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/* one loader, one cache-busting policy, one error path */
export async function loadContent(name, base = ''){
  const res = await fetch(`${base}content/${name}.json`, { cache:'no-cache' });
  if (!res.ok) throw new Error(`content/${name}.json → ${res.status}`);
  return res.json();
}
