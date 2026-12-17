/* The About page. What the app is and how to use it comes from <template id="about"> in index.html; who made it and when, from config.js.
   The rest is true of every app made this way, so it's written once here. */
'use strict';
document.body.insertAdjacentHTML('beforeend', `
<dialog id="aboutDlg" aria-labelledby="aboutH"><div class="top"><h2 id="aboutH"></h2><button data-close>Close</button></div><div class="in prose">
 <div id="aboutApp"></div>
 <h3>Where your data is kept</h3>
 <p>Everything you enter stays on this device, inside this app. There's no account, nothing is uploaded, and nobody else can see it. If someone else installs the app, they start with their own empty copy.</p>
 <p><strong>Clearing Chrome's data or losing the device deletes it, and uninstalling can too</strong>, so keep a backup.</p>
 <h3>How backups work</h3>
 <p id="aboutBackup"></p>
 <p>The app doesn't send that file anywhere. To keep a copy off the device, point a sync app at the folder.</p>
 <p>To move to a new device, install the app there, open <strong>Back up</strong> and choose the backup file under <strong>Restore</strong>. Restoring only adds what's missing.</p>
 <h3>About this app</h3>
 <dl class="info" id="aboutInfo"></dl>
 <p>It works without a connection. Updates arrive when you close it and open it again online. If it ever feels slow, tap the version number on the first screen to see how long the last save took.</p>
</div></dialog>`);

const About = {
  open() {
    $('aboutH').textContent = 'About ' + APP.name;
    $('aboutApp').replaceChildren($('about').content.cloneNode(true));
    const a = Backup.auto, when = a?.at ? (ymd(new Date(a.at)) === today() ? 'today' : fmtDate(ymd(new Date(a.at)))) + ' at ' + fmtTime(a.at) : '';
    $('aboutBackup').textContent = a ? `Automatic backup is on. After every change, the app saves a full copy as ${APP.slug}.json in your "${a.handle.name}" folder.${when ? ` It last did that ${when}.` : ''}`
      : !Backup.known ? 'The app is still checking your backup folder.'
      : Backup.can ? 'Automatic backup is off. Open Back up and choose a folder, and the app will save a full copy there after every change.'
      : "This browser can't back up automatically. Open Back up now and then to save a copy yourself.";
    const m = APP.made || {}, link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text).replaceAll('/', '/<wbr>')}</a>`, here = location.origin + location.pathname;
    $('aboutInfo').innerHTML = [['Version', esc(APP.version)], m.when && ['Made', esc(m.when)], m.by && ['Made by', esc(m.by)],
      /^https:/.test(m.code || '') && ['Code', link(m.code, m.code.replace('https://', ''))], ['Address', link(here, here.replace(/^https?:\/\//, ''))]]
      .filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    $('aboutDlg').showModal(); $('aboutDlg').scrollTop = 0;
  },
};
$('openAbout').onclick = () => About.open();
