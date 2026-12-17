/* Backup, restore, install and start-up (shared; don't edit per app). Loaded last.
   Automatic: rewrites one file in a folder the user picked, after every change. Chrome 132+ only.
   Manual: share, download, CSV, copy. Restore: merges a file in, never overwriting. */
'use strict';
document.body.insertAdjacentHTML('beforeend', `
<dialog id="bkDlg" aria-labelledby="bkH"><div class="top"><h2 id="bkH">Back up</h2><button data-close>Close</button></div><div class="in">
 <h3 class="first">Automatic backup</h3>
 <p id="aMsg"></p>
 <dl class="info" id="aInfo" hidden><dt>Status</dt><dd id="iState" role="status"></dd><dt>File</dt><dd id="iFile"></dd><dt>Folder</dt><dd id="iDir"></dd><dt>Last saved</dt><dd id="iAt"></dd></dl>
 <div id="aAsk" hidden><p class="strong" id="aQ"></p><div class="btns"><button class="go" id="aMerge">Restore it first</button><button class="sec" id="aReplace">Replace the file</button></div></div>
 <div class="btns" id="aBtns"><button class="go" id="aPick">Choose a folder</button><button class="sec" id="aNow">Back up now</button><button class="del" id="aOff">Turn off</button></div>
 <p class="err" id="aErr" role="alert"></p>
 <h3>Manual backup</h3>
 <p>Your data is kept only in this browser on this device. Share a backup to Dropbox, OneDrive or anywhere else so you can get it back.</p>
 <p class="hint" id="bLast"></p><p class="hint" id="bKeep"></p>
 <div class="btns"><button class="go" id="bShare">Share backup</button><button class="sec" id="bJson">Save to this device</button><button class="sec" id="bCsv">Save as CSV</button><button class="sec" id="bCopy">Copy backup text</button></div>
 <h3>Restore</h3><p>Adds anything in the file that's missing here. Nothing is removed or overwritten.</p>
 <label>Backup file (.json or .txt)<input type="file" id="bFile" accept=".json,.txt,application/json,text/plain"></label>
 <p class="strong" id="bMsg" role="status"></p>
</div></dialog>`);

const Backup = {
  file: APP.slug + '.json',
  can: 'showDirectoryPicker' in window,
  auto: null,      // { handle, at, rev, n }, remembered between visits
  known: false,    // whether the remembered folder has been read yet. Until then, don't claim there isn't one
  silent: false,   // reading it is taking too long
  state: 'ok',     // ok | paused | error
  why: '', step: '', busy: false, again: false, asked: false, pending: null, timer: 0, db: null,
  patience: 20000, doing: '', began: 0,

  /* Some Android storage calls can stall without an error, so each gets a limit. */
  limit(promise, doing) {
    let t;
    return Promise.race([promise, new Promise((_, no) => t = setTimeout(() => no(new Error('Android stopped responding while ' + doing + '.')), this.patience))]).finally(() => clearTimeout(t));
  },
  /* The folder goes in its own database, written only when it's chosen or turned off. Android can stall on anything that touches it,
     so when the last backup was made is kept apart, as a preference. */
  async remember(value) { this.mark(value); this.db ||= await openDb('backup-folder'); return value ? this.db.put('auto', value) : this.db.remove('auto'); },
  mark(a) { pref.set('last-auto', a ? JSON.stringify({ at: a.at, rev: a.rev, n: a.n }) : ''); },
  /* Called after the app's own data is loaded and on screen, and never waited for by it. If Android is slow it carries on once the folder arrives. */
  async recall() {
    if (!this.can) { this.known = true; return; }
    const slow = setTimeout(() => { this.silent = true; this.draw(); }, this.patience / 4);
    try {
      this.db ||= await openDb('backup-folder');
      const a = await this.db.get('auto') || null;
      if (a) { let m = {}; try { m = JSON.parse(pref.get('last-auto')) || {}; } catch {} this.auto ||= { ...a, ...m }; }
      this.known = true;
    } catch (e) { console.warn(e); this.known = true; }
    clearTimeout(slow); this.silent = false;
  },

  get waiting() { return !!this.auto && Data.rev !== this.auto.rev; },

  draw() {
    const a = this.auto, name = a?.handle.name, wait = this.waiting, some = !Data.empty;
    const stuck = !a && this.silent && !!pref.get('backup');
    $('auto').hidden = !a && !stuck;
    /* Short, as it shares a line with the version. The file, folder and full date are in the Back up sheet. */
    const brief = !a?.at ? '' : ymd(new Date(a.at)) === today() ? 'today at ' + fmtTime(a.at) : new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' at ' + fmtTime(a.at);
    $('auto').textContent = stuck ? 'Backup folder not responding' : !a ? '' : this.busy ? (this.doing === 'waiting for access' ? 'Waiting for access' : 'Backing up…') : wait && some ? 'Not backed up yet' : brief ? 'Backed up ' + brief : '';
    if (!$('auto').textContent) $('auto').hidden = true;
    $('aMsg').textContent = this.step || (!this.can ? "This browser can't write to a folder. Open the app in Chrome 132 or later to use automatic backup."
      : a ? '' : !this.known ? (this.silent ? "Android isn't responding about your backup folder. Your data is still being saved in the app, and backup carries on when it answers. If it doesn't, restart the phone." : 'Checking your backup folder…')
      : 'No folder chosen yet. Pick one, and the app will save a copy there after every change. Use a folder that syncs to Google Drive to keep one off this device too.');
    $('aInfo').hidden = !a || !!this.step;
    if (a) {
      const bad = wait && !this.busy && this.state !== 'ok';
      $('iFile').textContent = this.file; $('iDir').textContent = name;
      $('iAt').textContent = a.at ? fmtAt(a.at) + (a.n ? ` (${plural(a.n, 'record')})` : '') : 'Not saved yet';
      $('iState').className = bad ? 'bad' : '';
      $('iState').textContent = this.busy ? 'Saving…' : !some ? 'On. Nothing to save yet' : !wait ? 'On and up to date'
        : this.state === 'paused' ? 'Paused. Tap Back up now and allow access' : this.state === 'error' ? 'Failed. ' + this.why : 'Changes waiting to be saved';
    }
    $('aPick').hidden = !this.can; $('aPick').textContent = a ? 'Change folder' : 'Choose a folder'; $('aPick').className = a ? 'sec' : 'go';
    $('aNow').hidden = $('aOff').hidden = !a; $('aBtns').hidden = !!this.pending || !!this.step; $('aAsk').hidden = !this.pending;
    for (const i of ['bShare', 'bJson', 'bCsv', 'bCopy']) $(i).disabled = !some;
    const l = pref.get('backup');
    $('bLast').textContent = l && isDate(l) ? 'Last backup from this device: ' + fmtDate(l) + '.' : 'No backup saved from this device yet.';
    this.remind();
  },

  /* Automatic backup: warn only when a change hasn't reached the folder.
     Manual only: warn when there are changes and the last backup is 30 days old, or 7 days after first use if there's never been one. */
  remind() {
    if (!Data.live || !this.known) return;
    if (this.auto) {
      if (this.waiting && this.state === 'paused') note(`Automatic backup is paused. Allow access to "${this.auto.handle.name}" to carry on.`, 'Allow', () => this.run(true));
      else if (this.waiting && this.state === 'error') note('Automatic backup failed. ' + this.why, 'Fix', () => this.open());
      else note('');
      return;
    }
    const last = pref.get('backup'), base = last || pref.get('first'), changed = pref.get('changed');
    const days = isDate(base) ? dayNo(today()) - dayNo(base) : 0;
    note(!Data.empty && changed && changed >= base && days >= (last ? 30 : 7)
      ? (last ? `Last backup was ${days} days ago.` : "You haven't backed up yet.") + ' Keep a copy somewhere safe.' : '', 'Back up', () => this.open());
    if ($('note').hidden) note('');
  },

  async allowed(handle, ask) {
    const mode = { mode: 'readwrite' };
    let p = await this.limit(handle.queryPermission(mode), 'checking access');
    /* Asking only works just after a tap. It may never be answered, so it's limited too: the banner then offers Allow. */
    if (p !== 'granted' && ask) { this.doing = 'waiting for access'; this.draw(); try { p = await this.limit(handle.requestPermission(mode), 'asking for access'); } catch {} }
    return p === 'granted';
  },
  async write(dir, text) {
    const w = await (await dir.getFileHandle(this.file, { create: true })).createWritable();
    try { await w.write(text); await w.close(); } catch (e) { try { await w.abort(); } catch {} throw e; }
    if (await this.read(dir) !== text) throw new Error("The file didn't match after saving.");
  },
  async read(dir) { return (await (await dir.getFileHandle(this.file)).getFile()).text(); },

  changed() {
    this.draw();
    if (!this.auto) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { const ask = !this.asked; this.asked = true; this.run(ask); }, 400); // ask for lapsed access once per visit
  },
  async run(ask) {
    if (!this.auto || !Data.live) return;
    if (this.busy) { this.again = true; return; }
    if (Data.empty) { this.draw(); return; } // an empty app never overwrites a backup
    this.busy = true; this.doing = 'checking access'; this.began = performance.now(); this.draw();
    const { handle } = this.auto;
    try {
      if (!await this.allowed(handle, ask)) this.state = 'paused';
      else {
        this.doing = 'writing the file'; this.draw();
        const rev = Data.rev, n = Data.count;
        await this.limit(this.write(handle, Data.dump()), 'saving the file');
        if (this.auto?.handle === handle) { this.auto = { handle, at: Date.now(), rev, n }; this.mark(this.auto); }
        pref.set('backup', today()); this.state = 'ok'; timing.backup = performance.now() - this.began;
      }
    } catch (e) {
      console.warn(e);
      this.state = e?.name === 'NotAllowedError' ? 'paused' : 'error';
      this.why = e?.name === 'NotFoundError' ? "The folder can't be found. Choose it again." : e?.message || 'Choose the folder again.';
    }
    this.busy = false; this.draw();
    if (this.again) { this.again = false; return this.run(false); }
    return this.state;
  },

  open() {
    this.pending = null; this.step = '';
    $('aErr').textContent = pref.get('picking') && !this.auto ? 'The app restarted while you were choosing a folder, so it was lost. Please choose it again.' : '';
    pref.set('picking', ''); $('bMsg').textContent = ''; $('bKeep').textContent = '';
    const share = this.canShare(); $('bShare').hidden = !share; $('bJson').className = share ? 'sec' : 'go'; $('bCsv').hidden = !App.csv;
    this.draw(); if (!$('bkDlg').open) $('bkDlg').showModal();
    this.protect(true).then(k => $('bKeep').textContent = k === true ? 'The browser has agreed not to clear this data automatically.'
      : k === false ? 'The browser may clear this data if the device runs very low on space. Installing the app helps prevent that.' : '');
  },
  async protect(ask) { try { const s = navigator.storage; return await s.persisted() || (ask ? await s.persist() : false); } catch { return null; } },

  say(step) { this.step = step; this.draw(); },
  async pick() {
    $('aErr').textContent = '';
    if (!Data.live) { $('aErr').textContent = 'Your saved data is still loading. Try again in a moment.'; return; }
    let dir;
    pref.set('picking', '1'); this.say('Waiting for you to choose a folder…');
    try { dir = await window.showDirectoryPicker({ id: 'backup', mode: 'readwrite', startIn: 'documents' }); }
    catch (e) {
      $('aErr').textContent = e?.name === 'AbortError'
        ? "No folder was chosen. If you did pick one, Android or Chrome didn't pass it on. Make a new folder inside Documents, choose that, and tap Allow when asked."
        : `That folder can't be used (${e?.name || 'unknown error'}). Try making a new folder inside Documents.`;
    }
    pref.set('picking', '');
    if (!dir) return this.say('');
    this.say(`Checking "${dir.name}"…`);
    try {
      let j = null;
      try { j = JSON.parse(await this.limit(this.read(dir), 'reading the folder')); }
      catch (e) { if (e?.name !== 'NotFoundError' && !(e instanceof SyntaxError)) throw e; }
      if (Data.isBackup(j) && Data.missing(j).length) {
        this.pending = { dir, j }; this.say('');
        $('aQ').textContent = `"${dir.name}" already has a backup${isDate(String(j.exported).slice(0, 10)) ? ' from ' + fmtDate(j.exported.slice(0, 10)) : ''}, including data that isn't in this app.`;
        $('aReplace').hidden = Data.empty; return;
      }
      await this.begin(dir);
    } catch (e) { this.pending = null; this.say(''); $('aErr').textContent = "Couldn't use that folder. " + (e?.message || e?.name || ''); }
  },
  async begin(dir) {
    this.pending = null; this.known = true; this.say(`Saving to "${dir.name}"…`);
    this.auto = { handle: dir, at: 0, rev: -1, n: 0 }; this.state = 'ok';
    await this.limit(this.remember(this.auto), 'remembering the folder');
    this.step = ''; this.report(await this.run(true), 'Folder chosen and backup saved'); this.draw();
  },
  report(state, ok) {
    $('aErr').textContent = state === 'error' ? this.why : state === 'paused' ? 'Chrome needs your permission to write to that folder. Tap Back up now to allow it.' : '';
    if (state === 'ok') toast(ok);
  },

  /* Chrome on Android only shares some file types. Plain text is one and JSON isn't, so a shared backup is the same JSON named .txt. */
  make(ext, text, type) { return new File([text], `${APP.slug}-${today()}.${ext}`, { type }); },
  canShare() { try { return !!navigator.canShare?.({ files: [this.make('txt', 'x', 'text/plain')] }); } catch { return false; } },
  download(file) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  done(text) { pref.set('backup', today()); this.draw(); $('bMsg').textContent = text; },
};

$('openBackup').onclick = () => Backup.open();
$('aPick').onclick = () => Backup.pick();
$('aNow').onclick = async () => Backup.report(await Backup.run(true), 'Backed up');
$('aOff').onclick = async () => {
  const old = Backup.auto; clearTimeout(Backup.timer); Backup.auto = null; await Backup.remember(null); Backup.draw();
  toast('Automatic backup is off', async () => { await Backup.remember(old); Backup.auto = old; Backup.draw(); Backup.run(false); });
};
$('aMerge').onclick = async () => {
  if (!Backup.pending) return;
  const { dir, j } = Backup.pending;
  try { const r = await Data.merge(j); await Backup.begin(dir); toast(r.text); } catch (e) { $('aErr').textContent = errText(e); }
};
$('aReplace').onclick = () => Backup.pending && Backup.begin(Backup.pending.dir).catch(e => { Backup.say(''); $('aErr').textContent = e?.message || errText(e); });

$('bShare').onclick = async () => {
  const text = Data.dump();
  try { await navigator.share({ files: [Backup.make('txt', text, 'text/plain')] }); Backup.done('Backup shared. Check it arrived.'); }
  catch (e) {
    if (e?.name === 'AbortError') { $('bMsg').textContent = 'Sharing cancelled.'; return; }
    Backup.download(Backup.make('json', text, 'application/json')); Backup.done("Sharing didn't work, so the file was sent to Downloads instead.");
  }
};
$('bJson').onclick = () => { Backup.download(Backup.make('json', Data.dump(), 'application/json')); Backup.done('Saving to Downloads.'); };
$('bCsv').onclick = () => {
  const cell = v => /[",\r\n]/.test(v = String(v ?? '')) ? '"' + v.replace(/"/g, '""') + '"' : v;
  Backup.download(Backup.make('csv', '\ufeff' + App.csv().map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv')); $('bMsg').textContent = 'Saving to Downloads.';
};
$('bCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(Data.dump()); $('bMsg').textContent = 'Copied. Paste it into a text file ending in .json.'; }
  catch { $('bMsg').textContent = "Copying isn't allowed here."; }
};
$('bFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  e.target.disabled = true;
  try {
    let j; try { j = JSON.parse(await f.text()); } catch {}
    if (!Data.live) $('bMsg').textContent = 'Your saved data is still loading. Try again in a moment.';
    else if (!Data.isBackup(j)) $('bMsg').textContent = `That isn't a ${APP.name} backup file.`;
    else { $('bMsg').textContent = 'Restoring…'; $('bMsg').textContent = (await Data.merge(j)).text; }
  } catch (x) { $('bMsg').textContent = errText(x) + ' Anything restored so far is kept.'; }
  e.target.disabled = false; e.target.value = ''; Backup.draw();
};

/* Install button: shown only when the browser offers it */
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { $('install').hidden = true; Backup.protect(true); });
$('install').onclick = async () => { const i = installer; installer = null; $('install').hidden = true; await i?.prompt(); };

/* Start */
Data.onChange.push(() => Backup.changed());
(async () => {
  if (!await Data.start()) return; // the app's own data first: nothing about backup may hold it up
  if (!Data.empty) Backup.protect(true);
  await Backup.recall();
  Backup.draw(); if (Backup.waiting) Backup.run(false);
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
