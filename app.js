/* Habitual. A record is a habit with one fixed level; each tap adds one entry to it.
   Points are always worked out from the current level and never stored. */
'use strict';
const LEVELS = [[3, 'Very good'], [2, 'Good'], [1, 'Slightly good'], [-1, 'Slightly bad'], [-2, 'Bad'], [-3, 'Very bad']];
/* Colour shows the level, not the habit: deeper means better or worse. Two habits on one level look the same; pick one to see it alone. */
const SHADES = { 1: '#cdf5dc', 2: '#62d592', 3: '#12a355', '-1': '#ffcdc0', '-2': '#ff8069', '-3': '#e3261c' };
const IDEAS = [['Workout', 2], ['Walk', 1], ['Read', 1], ['Cake', -1], ['Smoking', -1], ['Late night', -1]];
const colour = h => SHADES[h.level];
const signed = n => n > 0 ? '+' + n.toLocaleString('en-GB') : n < 0 ? '−' + (-n).toLocaleString('en-GB') : '0';

const App = {
  clean: {
    habits: r => {
      const level = Math.max(-3, Math.min(3, Math.round(+r.level) || 1));
      return {
        name: String(r.name ?? ''), level, off: r.off === true,
        entries: (Array.isArray(r.entries) ? r.entries : []).filter(e => e && isDate(e.d))
          .map(e => ({ id: String(e.id || uid()), d: e.d, t: +e.t || 0 }))
          .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t),
      };
    },
  },
  render() { drawBoard(); if ($('habitsDlg').open) drawHabits(); if (editing) drawEdit(); },
  csv: () => [['Date', 'Time', 'Habit', 'Points'], ...Data.habits.flatMap(h => h.entries.map(e => [e.d, e.t ? fmtTime(e.t) : '', h.name, h.level])).sort((a, b) => a[0] + a[1] < b[0] + b[1] ? -1 : 1)],
};

/* ---- Dates ---- */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const noon = s => new Date(s + 'T12:00');
const plus = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return ymd(d); };
const weekday = s => (noon(s).getDay() + 6) % 7; // Monday is 0
const short = s => noon(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dayName = s => s === today() ? 'Today' : s === plus(today(), -1) ? 'Yesterday' : DAYS[weekday(s)] + ' ' + (s.slice(0, 4) === today().slice(0, 4) ? short(s) : fmtDate(s));

/* ---- What's on screen. day is null for today, so it moves on by itself at midnight ---- */
let per = [0, 1, 2].includes(+pref.get('per')) ? +pref.get('per') : 0, page = 0, day = null, pickedBar = null, editing = null;
let only = null; // the one habit being shown, or null for all
const logDay = () => day || today();
const SPAN = [14, 12, 12];

/* The bars on this page, oldest first: { from, to, label, title } */
function bars() {
  const now = today();
  return Array.from({ length: SPAN[per] }, (_, j) => {
    const ago = SPAN[per] - 1 - j + page * SPAN[per];
    if (per === 0) { const d = plus(now, -ago); return { from: d, to: d, label: DAYS[weekday(d)][0], title: dayName(d) }; }
    if (per === 1) { const a = plus(now, -weekday(now) - 7 * ago), b = plus(a, 6); return { from: a, to: b > now ? now : b, label: short(a), title: ago ? 'Week of ' + short(a) : 'This week' }; }
    const m = noon(now); m.setDate(1); m.setMonth(m.getMonth() - ago);
    const a = ymd(m), e = new Date(m); e.setMonth(e.getMonth() + 1); e.setDate(0); const b = ymd(e);
    return { from: a, to: b > now ? now : b, label: m.toLocaleDateString('en-GB', { month: 'short' })[0], title: m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
  });
}
/* Shades and names alternate weeks, months or quarters. Which ones are shaded goes by the calendar, so it doesn't swap over as time passes.
   A week that crosses two months belongs to the one its Monday is in. */
function groups(B, w) {
  const G = [];
  B.forEach((b, j) => {
    const y = +b.from.slice(0, 4), m = +b.from.slice(5, 7) - 1, q = Math.floor(m / 3), monday = plus(b.from, -weekday(b.from));
    const n = [Math.floor((dayNo(monday) + 3) / 7), y * 12 + m, y * 4 + q][per];
    if (G.at(-1)?.n !== n) G.push({ n, a: j, name: [short(monday), noon(b.from).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3), 'Q' + (q + 1)][per] });
    G.at(-1).b = j;
  });
  const tall = per === 1 ? 226 : 244; // Weeks shows the names instead of dates, so needs no extra row
  const shade = G.filter(g => g.n % 2).map(g => `<rect class="shade" x="${g.a * w}" y="0" width="${(g.b - g.a + 1) * w}" height="${tall}"/>`).join('');
  const names = G.map((g, i) => {
    const bars = g.b - g.a + 1, now = !page && i === G.length - 1, edge = per === 0 && bars === 1; // a part week has less room
    if (edge && !i) return '';
    return `<text x="${edge ? 328 : (g.a + g.b + 1) * w / 2}" y="${tall - 5}" text-anchor="${edge ? 'end' : 'middle'}" font-size="13" font-weight="${now ? 900 : 700}" fill="${now ? 'var(--pop)' : 'var(--soft)'}">${per === 0 && bars > 2 ? 'w/c ' : ''}${g.name}</text>`;
  }).join('');
  return { tall, back: `<g class="group" aria-hidden="true">${shade}</g>`, front: `<g class="group" aria-hidden="true">${names}</g>` };
}
const count = (h, from, to) => { let n = 0; for (const e of h.entries) if (e.d >= from && e.d <= to) n++; return n; };
const points = (from, to) => Data.habits.reduce((t, h) => t + h.level * count(h, from, to), 0);
const inOrder = () => [...Data.habits.filter(h => h.level > 0), ...Data.habits.filter(h => h.level < 0)];
const tally = (from, to) => inOrder().map(h => [h.name, count(h, from, to)]).filter(x => x[1]).map(x => x[0] + ' ' + x[1].toLocaleString('en-GB')).join(', ') || 'Nothing logged';

/* The same, but for what the chart is showing */
const seen = () => Data.habits.filter(h => !only || h.id === only);
const score = (from, to) => only ? seen().reduce((t, h) => t + count(h, from, to), 0) : points(from, to);
const figure = n => only ? n.toLocaleString('en-GB') : signed(n);
const detail = (from, to) => only ? (score(from, to) === 1 ? 'time' : 'times') : tally(from, to);

function drawBoard() {
  if (only && !Data.habits.some(h => h.id === only && !h.off)) only = null; // deleted, or no longer has a button
  const none = !Data.habits.length;
  $('sum').textContent = ''; $('empty').hidden = !none; $('board').hidden = none;
  if (none) return;
  const B = bars(), now = today(), first = Data.habits.reduce((m, h) => h.entries[0] && h.entries[0].d < m ? h.entries[0].d : m, now);
  $('range').hidden = !page; $('range').textContent = fmtDate(B[0].from) + ' to ' + fmtDate(B.at(-1).to);

  for (const b of $('per').children) b.setAttribute('aria-pressed', +b.dataset.per === per);
  $('newer').disabled = !page; $('older').disabled = B[0].from <= first && !(per === 0 && page < 1);

  /* Chart: in Days every entry is its own block; Weeks and Months join them up per habit, mildest nearest the line.
     The line and scale always come from every habit, so picking one only hides the others. Its own bars then sit on the line. */
  const H = [...Data.habits].sort((a, b) => Math.abs(a.level) - Math.abs(b.level)), C = B.map(b => H.map(h => count(h, b.from, b.to)));
  const most = s => Math.max(3, ...C.map(c => c.reduce((t, n, i) => t + (Math.sign(H[i].level) === s ? n * Math.abs(H[i].level) : 0), 0)));
  const up = most(1), k = 184 / (up + most(-1)), zero = 6 + up * k, w = 328 / B.length, bw = Math.min(22, w - 5);

  /* The band: good minus bad per bar, averaged over what's showing. Green above the line, red below. Days before the first
     entry ever don't count, and it goes by days covered, so a week or month that has only just started doesn't drag it down.
     Its height isn't on the bars' scale: about 3 times that near the line, easing off so it never reaches the edge, and never too thin to see.
     Exactly even has no band, so the centre line turns dashed instead. With nothing logged it stays solid. */
  const a = first > B[0].from ? first : B[0].from, z = B.at(-1).to, covered = a > z ? 0 : dayNo(z) - dayNo(a) + 1;
  const net = seen().reduce((t, h) => t + h.level * count(h, a, z), 0), mean = covered ? net / covered * [1, 7, 365.25 / 12][per] : 0;
  const mid = zero + 1, room = mean > 0 ? mid - 6 : 193 - mid, edge = mid - Math.sign(mean) * Math.max(4, room * (1 - Math.exp(-Math.abs(mean) * k * 3 / room)));
  const even = !mean && seen().some(h => count(h, a, z));
  const tint = mean > 0 ? '#3ddc84' : '#ff5c4d';
  const band = !mean ? '' : `<g class="mean" role="img" aria-label="Average ${signed(Math.round(mean * 10) / 10)} a ${['day', 'week', 'month'][per]}"><rect class="band ${mean > 0 ? 'up' : 'down'}" x="0" width="328" y="${Math.min(mid, edge)}" height="${Math.abs(edge - mid)}"/></g>`;
  const rim = !mean ? '' : `<g class="mean"><line x1="0" x2="328" y1="${edge}" y2="${edge}" stroke="${tint}" stroke-width="1.5"/></g>`;
  const group = groups(B, w);
  $('chart').innerHTML = `<svg viewBox="0 0 328 ${group.tall}" role="group" aria-label="Good above the line, bad below">${band}${group.back}${B.map((b, j) => {
    const x = j * w + (w - bw) / 2, last = j === B.length - 1, on = per === 0 ? b.from === day : pickedBar === j, high = { 1: 0, '-1': 0 };
    const blocks = H.map((h, i) => {
      if (only && h.id !== only) return '';
      const n = C[j][i], s = Math.sign(h.level), each = Math.abs(h.level) * k, parts = per === 0 ? n : n ? 1 : 0, tall = per === 0 ? each : n * each;
      return Array.from({ length: parts }, () => {
        const y = high[s]; high[s] += tall;
        return `<rect x="${x}" y="${s > 0 ? zero - 1 - y - tall : zero + 3 + y}" width="${bw}" height="${Math.max(.8, tall - Math.min(2, tall * .25))}" rx="${Math.min(3, tall / 4)}" fill="${colour(h)}"/>`;
      }).join('');
    }).join('');
    return `<g data-bar="${j}" role="button" tabindex="0" aria-label="${esc(`${b.title}, ${figure(score(b.from, b.to))} ${detail(b.from, b.to)}`)}"><rect class="hit" x="${j * w}" y="0" width="${w}" height="226" rx="6" fill="${on ? '#ffffff26' : 'transparent'}"/>${blocks}${per !== 1
      ? `<text x="${x + bw / 2}" y="221" text-anchor="middle" font-size="13" font-weight="${last && !page ? 900 : 700}" fill="${last && !page ? 'var(--pop)' : 'var(--soft)'}">${b.label}</text>` : ''}</g>`;
  }).join('')}<line x1="0" x2="328" y1="${zero + 1}" y2="${zero + 1}" stroke="#fff" ${even ? 'stroke-width="3" stroke-dasharray="9 6.95" role="img" aria-label="Good and bad are even"' : 'stroke-width="2"'}/>${rim}${group.front}</svg>`;

  /* The day being logged to */
  const d = logDay(), list = Data.habits.flatMap(h => h.entries.filter(e => e.d === d).map(e => ({ h, e }))).sort((a, b) => a.e.t - b.e.t);
  const bar = pickedBar != null ? B[pickedBar] : null; // a week or month that's been tapped
  $('dayH').textContent = bar ? (only ? Data.find('habits', only).name + ', ' + bar.title.replace(/^(This|Week)/, w => w.toLowerCase()) : bar.title + ', ' + signed(points(bar.from, bar.to))) : (d === now ? 'Today' : 'Adding to ' + (dayName(d) === 'Yesterday' ? 'yesterday' : dayName(d))) + ', ' + signed(points(d, d));
  $('toToday').hidden = !day && !bar; $('showAll').hidden = !only || !!day || !!bar; $('openHabits').hidden = !!day || !!bar || !!only;
  $('entries').innerHTML = bar ? `<span>${esc(only ? figure(score(bar.from, bar.to)) + ' ' + detail(bar.from, bar.to) : tally(bar.from, bar.to))}</span>` : list.map(({ h, e }) => `<button data-habit="${esc(h.id)}" data-entry="${esc(e.id)}" aria-label="Remove ${esc(h.name)}${e.t ? ' at ' + fmtTime(e.t) : ''}"><i class="sw" style="--c:${colour(h)}"></i>${esc(h.name)}${e.t ? ` <small>${fmtTime(e.t)}</small>` : ''} <span aria-hidden="true">×</span></button>`).join('') || `<span>${Data.habits.some(h => h.entries.length) ? 'Nothing logged yet' : 'Tap a habit each time you do it'}</span>`;

  /* Each habit is two buttons: the name shows it alone on the chart, the plus logs one.
     They're kept, not redrawn, so a second quick tap is never lost halfway through. */
  const shown = inOrder().filter(h => !h.off), box = $('log'), old = new Map([...box.children].map(b => [b.dataset.id, b]));
  shown.forEach((h, i) => {
    let b = old.get(h.id); old.delete(h.id);
    if (!b) {
      b = document.createElement('div'); b.dataset.id = h.id;
      b.innerHTML = '<button class="see"><span></span><small></small></button><button class="add"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg></button>';
    }
    if (box.children[i] !== b) box.insertBefore(b, box.children[i] || null);
    const n = count(h, d, d), [see, add] = b.children;
    b.style.setProperty('--c', colour(h)); b.className = n ? 'done' : '';
    see.children[0].textContent = h.name; see.children[1].textContent = n ? n + (d === now ? ' today' : ' logged') : signed(h.level) + ' each';
    see.setAttribute('aria-pressed', only === h.id); see.setAttribute('aria-label', `Show only ${h.name} on the chart`);
    add.setAttribute('aria-label', `Add one ${h.name}, ${n} so far`);
  });
  old.forEach(b => b.remove());
}

/* ---- Logging. Saves run one at a time, so quick taps all count ---- */
let queue = Promise.resolve();
function save(work) {
  $('logErr').textContent = '';
  return queue = queue.then(work).catch(e => { console.warn(e); $('logErr').textContent = errText(e); });
}
const setEntries = (id, change) => { const h = Data.find('habits', id); return h && Data.update('habits', id, { entries: change(h.entries) }); };

$('log').onclick = e => {
  const b = e.target.closest('button'), id = b?.parentNode.dataset.id; if (!id) return;
  if (b.classList.contains('see')) { only = only === id ? null : id; drawBoard(); return; }
  const d = logDay(), entry = { id: uid(), d, t: d === today() ? Date.now() : 0 };
  pickedBar = null;
  save(async () => { await setEntries(id, list => [...list, entry]); $('entries').scrollLeft = entry.t ? 1e6 : 0; });
};
$('entries').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const { habit, entry } = b.dataset, h = Data.find('habits', habit), gone = h?.entries.find(x => x.id === entry); if (!gone) return;
  save(async () => {
    await setEntries(habit, list => list.filter(x => x.id !== entry));
    toast(h.name + ' removed', () => setEntries(habit, list => list.some(x => x.id === entry) ? list : [...list, gone]));
  });
};

/* ---- Moving around the chart ---- */
$('per').onclick = e => { const p = e.target.dataset.per; if (p == null) return; per = +p; page = 0; day = pickedBar = null; pref.set('per', per); drawBoard(); };
$('older').onclick = () => { page++; day = pickedBar = null; drawBoard(); };
$('newer').onclick = () => { page = Math.max(0, page - 1); day = pickedBar = null; drawBoard(); };
$('toToday').onclick = () => { if (day) page = 0; day = pickedBar = null; drawBoard(); };
function pickBar(g) {
  const j = +g.dataset.bar;
  if (per === 0) { const d = bars()[j].from; day = d === day || d === today() ? null : d; } else pickedBar = pickedBar === j ? null : j;
  drawBoard(); return j;
}
$('chart').onclick = e => { const g = e.target.closest('g'); if (g) pickBar(g); };
$('chart').onkeydown = e => { if (e.key !== 'Enter' && e.key !== ' ') return; const g = e.target.closest('g'); if (!g) return; e.preventDefault(); const j = pickBar(g); $('chart').querySelector(`[data-bar="${j}"]`).focus(); };
$('showAll').onclick = () => { only = null; drawBoard(); };
let lastDay = today();
document.addEventListener('visibilitychange', () => { if (document.hidden || !Data.live) return; if (lastDay !== today()) { lastDay = today(); day = pickedBar = null; page = 0; } drawBoard(); });

/* ---- Habits ---- */
for (const s of [$('addLevel'), $('editLevel')]) s.innerHTML = LEVELS.map(([n, t]) => `<option value="${n}">${t} (${signed(n)})</option>`).join('');
const levelName = n => LEVELS.find(l => l[0] === n)[1];
const taken = (name, but) => Data.habits.some(h => h.id !== but && h.name.toLowerCase() === name.toLowerCase());
const create = (name, level) => Data.put('habits', { name, level, off: false, entries: [] });

function openHabits() { $('addF').reset(); $('addLevel').value = 1; $('addErr').textContent = ''; $('addOk').hidden = true; drawHabits(); $('habitsDlg').showModal(); $('habitsDlg').scrollTop = 0; }
function drawHabits() {
  $('ideas').innerHTML = IDEAS.filter(([n]) => !taken(n)).map(([n, l]) => `<button data-name="${n}" data-level="${l}">${n} ${signed(l)}</button>`).join('');
  $('mine').hidden = !Data.habits.length;
  $('habitList').innerHTML = inOrder().map(h => `<div class="row"><span><i class="sw" style="--c:${colour(h)}"></i><span style="display:block"><strong>${esc(h.name)}</strong><small>${levelName(h.level)}, ${signed(h.level)} each${h.off ? '. Stopped' : ''}</small></span></span><span></span><button data-edit="${esc(h.id)}" aria-label="Edit ${esc(h.name)}">Edit</button></div>`).join('');
}
const added = name => { $('addOk').textContent = name + ' added. Add another, or close.'; $('addOk').hidden = false; };
$('start').onclick = $('openHabits').onclick = openHabits;
$('ideas').onclick = e => { const b = e.target.closest('button'); if (!b) return; const { name, level } = b.dataset; act(b, $('addErr'), async () => { if (taken(name)) return; await create(name, +level); added(name); }); };
$('addF').onsubmit = e => { e.preventDefault(); act($('addGo'), $('addErr'), async () => {
  const name = $('addName').value.trim();
  if (!name) return 'Give it a name.';
  if (taken(name)) return name + ' already exists.';
  await create(name, +$('addLevel').value); $('addName').value = ''; added(name); $('addName').focus();
}); };
$('habitList').onclick = e => { const id = e.target.closest('[data-edit]')?.dataset.edit; if (id) openEdit(id); };

function openEdit(id) {
  editing = id; const h = Data.find('habits', id);
  $('editName').value = h.name; $('editLevel').value = h.level; $('editErr').textContent = '';
  drawEdit(); $('editDlg').showModal(); $('editDlg').scrollTop = 0;
}
function drawEdit() {
  const h = Data.find('habits', editing); if (!h) { $('editDlg').close(); return; }
  $('editH').textContent = h.name; $('stop').textContent = h.off ? 'Track again' : 'Stop tracking';
  $('editInfo').textContent = h.entries.length ? `Logged ${plural(h.entries.length, 'time')} since ${fmtDate(h.entries[0].d)}.` : 'Not logged yet.';
}
$('editDlg').addEventListener('close', () => editing = null);
$('editF').onsubmit = e => { e.preventDefault(); act($('editGo'), $('editErr'), async () => {
  const h = Data.find('habits', editing), name = $('editName').value.trim(), level = +$('editLevel').value;
  if (!name) return 'Give it a name.';
  if (taken(name, h.id)) return name + ' already exists.';
  await Data.update('habits', h.id, { name, level });
  $('editDlg').close(); toast(name + ' saved');
}); };
$('stop').onclick = () => act($('stop'), $('editErr'), async () => { const h = Data.find('habits', editing); await Data.update('habits', h.id, { off: !h.off }); toast(h.off ? h.name + ' is being tracked again' : h.name + ' stopped. Its history is kept'); });
$('del').onclick = () => act($('del'), $('editErr'), async () => { const h = Data.find('habits', editing); await Data.remove('habits', h.id); if ($('editDlg').open) $('editDlg').close(); toast(h.name + ' deleted', () => Data.put('habits', h)); });
