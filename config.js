/* The one place that names the app. Read by every page script and by the service worker.
   version: shown under the app's name. Raise it with every push: see "Version numbers" in the framework's docs/process.md.
   made: shown on the About page. Leave any part empty to hide it.
   slug: prefixes every stored name. NEVER change it once the app has real data, or that data will seem to vanish.
   collections: the kinds of record stored; each gets its own database. Add names freely, never rename one. */
self.APP = {
  name: 'Habitual',
  version: '1.6.0',
  slug: 'habitual',
  collections: ['habits'],
  made: { when: 'December 2026', by: 'relentless, with Claude', code: 'https://github.com/relentless/Habitual' },
  /* Every file the app needs offline. Add new files here. */
  files: ['./', 'config.js', 'style.css', 'app.js', 'manifest.webmanifest',
    'shared/ui.js', 'shared/store.js', 'shared/data.js', 'shared/backup.js', 'shared/about.js',
    'fonts/nunito.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'],
};
