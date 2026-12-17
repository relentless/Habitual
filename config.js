/* The one place that names the app. Read by every page script and by the service worker.
   slug: prefixes every stored name. NEVER change it once the app has real data, or that data will seem to vanish.
   collections: the kinds of record stored; each gets its own database. Add names freely, never rename one. */
self.APP = {
  name: 'Habitual',
  slug: 'habitual',
  collections: ['habits'],
  /* Every file the app needs offline. Add new files here. */
  files: ['./', 'config.js', 'style.css', 'app.js', 'manifest.webmanifest',
    'shared/ui.js', 'shared/store.js', 'shared/data.js', 'shared/backup.js',
    'fonts/nunito.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'],
};
