/* Small helpers used everywhere (shared; don't edit per app). */
'use strict';
const $ = id => document.getElementById(id);
if ($('version')) $('version').textContent = 'v' + APP.version;
/* Every stored or typed value must pass through esc() before it joins an HTML string. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, one, many = one + 's') => n.toLocaleString('en-GB') + ' ' + (n === 1 ? one : many);
const byText = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });

/* Dates are stored as local YYYY-MM-DD text. Never use toISOString() for "today": it's wrong around midnight in summer. */
const two = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
const today = () => ymd(new Date());
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s + 'T12:00'));
const dayNo = s => Math.round(new Date(s + 'T12:00').getTime() / 864e5);
const fmtDate = s => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = t => { const d = new Date(t); return two(d.getHours()) + ':' + two(d.getMinutes()); };
const fmtAt = t => fmtDate(ymd(new Date(t))) + ' at ' + fmtTime(t);

/* Preferences only (last view, last sort). Records belong in Data. */
const pref = {
  get(k) { try { return localStorage.getItem(APP.slug + ':' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(APP.slug + ':' + k, v); } catch {} },
};

/* The yellow banner: something the user should act on. Call note('') to clear it. */
function note(text, label, go) {
  const [s, b] = $('note').children;
  $('note').hidden = !text; s.textContent = text || '';
  b.hidden = !label; b.textContent = label || ''; b.onclick = go || null;
}

/* A short confirmation, with Undo when one is passed. It moves into an open dialog, as anything outside one can't be tapped. */
let toastTimer;
function toast(text, undo) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = '<span></span><button>Undo</button>'; }
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t);
  const [s, b] = t.children;
  s.textContent = text; b.hidden = !undo; b.disabled = false; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, undo ? 8000 : 3000);
  b.onclick = async () => { b.disabled = true; try { await undo(); t.hidden = true; } catch (e) { toast(errText(e)); } };
}
document.addEventListener('close', e => { if ($('toast') && e.target.contains($('toast'))) document.body.append($('toast')); }, true);
document.addEventListener('click', e => e.target.closest?.('[data-close]')?.closest('dialog').close());

const errText = e => e?.code === 'quota_exceeded' ? 'This device is out of storage. Free up some space, then try again.'
  : e?.code === 'missing' ? 'That was deleted in another window.'
  : "Couldn't save. Close the app, open it again and retry.";

/* How long the last change took, as phones can be slow in ways a desktop can't show. Tap the version number to read it. */
const timing = { save: null, shown: null, backup: null };
const secs = ms => (ms / 1000).toFixed(2) + ' s';
$('version')?.addEventListener('click', () => toast([
  timing.save == null ? 'Nothing saved since opening' : 'Saved in ' + secs(timing.save), timing.shown != null && 'shown in ' + secs(timing.shown),
  Backup.busy ? `backup ${Backup.doing} for ${secs(performance.now() - Backup.began)}` : timing.backup != null && 'backed up in ' + secs(timing.backup),
].filter(Boolean).join(', ')));

/* Runs a save from a button: blocks double taps, shows problems beside the form, and keeps what was typed.
   fn returns a message if the input isn't valid, or nothing if it saved. */
async function act(button, errEl, fn) {
  if (button.disabled) return;
  errEl.textContent = '';
  if (!Data.live) { errEl.textContent = 'Your saved data is still loading. Try again in a moment.'; return; }
  button.disabled = true;
  try { errEl.textContent = await fn() || ''; } catch (e) { console.warn(e); errEl.textContent = errText(e); }
  button.disabled = false;
}
