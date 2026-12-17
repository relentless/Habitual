/* The app's records in memory, kept in step with storage (shared; don't edit per app).
   Read:   Data.items                          an array of { id, ...fields }, already cleaned
   Write:  await Data.put('items', record)     adds or replaces; makes an id if there isn't one, and returns it
           await Data.update('items', id, {…}) changes only those fields
           await Data.remove('items', id)
   Every write is saved, redraws the screen through App.render(), and triggers the automatic backup. */
'use strict';
const Data = {
  live: false, rev: 0, stores: {}, onChange: [],

  async put(kind, record) {
    const { id = uid(), ...rest } = record;
    await this.stores[kind].put(id, rest); this.changed(); return id;
  },
  async update(kind, id, patch) { await this.stores[kind].update(id, patch); this.changed(); },
  async remove(kind, id) { await this.stores[kind].remove(id); this.changed(); },
  find(kind, id) { return this[kind].find(r => r.id === id); },
  get empty() { return APP.collections.every(k => !this[k].length); },
  get count() { return APP.collections.reduce((n, k) => n + this[k].length, 0); },

  changed() {
    this.rev = (+pref.get('rev') || 0) + 1;
    pref.set('rev', this.rev); pref.set('changed', today());
    if (!pref.get('first')) pref.set('first', today());
    this.onChange.forEach(f => f());
  },
  load(kind, rows) { this[kind] = rows.map(([id, row]) => ({ ...App.clean[kind](row || {}), id })); },

  /* Backup file: { app, version, exported, <collection>: [records] } */
  dump() {
    return JSON.stringify({ app: APP.slug, version: 1, exported: new Date().toISOString(),
      ...Object.fromEntries(APP.collections.map(k => [k, this[k]])) }, null, 1);
  },
  isBackup: j => !!j && j.app === APP.slug && APP.collections.some(k => Array.isArray(j[k])),

  /* What a backup holds that this app doesn't. Missing records are added whole. In a record that exists in both,
     only missing entries in its lists (arrays of things with an id) are added. Nothing is overwritten or removed. */
  missing(j) {
    const out = [];
    for (const kind of APP.collections) for (const raw of Array.isArray(j[kind]) ? j[kind] : []) {
      if (!raw || !/^[\w-]{1,60}$/.test(raw.id)) continue;
      const there = { ...App.clean[kind](raw), id: raw.id }, here = this.find(kind, raw.id);
      if (!here) { out.push({ kind, record: there }); continue; }
      const patch = {}; let added = 0;
      for (const [field, list] of Object.entries(there)) {
        if (!Array.isArray(list) || !Array.isArray(here[field])) continue;
        const extra = list.filter(x => x?.id && !here[field].some(y => y.id === x.id));
        if (extra.length) { patch[field] = [...here[field], ...extra]; added += extra.length; }
      }
      if (added) out.push({ kind, id: raw.id, patch: App.clean[kind]({ ...here, ...patch }), fields: Object.keys(patch), added });
    }
    return out;
  },
  async merge(j) {
    let records = 0, entries = 0;
    for (const m of this.missing(j)) {
      if (m.record) { await this.put(m.kind, m.record); records++; }
      else { await this.update(m.kind, m.id, Object.fromEntries(m.fields.map(f => [f, m.patch[f]]))); entries += m.added; }
    }
    return { records, entries, text: records || entries
      ? 'Restored ' + [records && plural(records, 'record'), entries && plural(entries, 'entry', 'entries')].filter(Boolean).join(' and ') + '.'
      : 'Everything in that file is already here.' };
  },

  async start() {
    const slow = setTimeout(() => note('This is taking longer than it should. Your data is still stored. Close any other copies of this app, including browser tabs, then open it again. If that doesn\'t help, restart the phone.'), 6000);
    try {
      for (const kind of APP.collections) {
        const s = this.stores[kind] = await openDb(kind);
        this.load(kind, await s.all());
        s.subscribe(rows => { this.load(kind, rows); if (this.live) App.render(); });
      }
      this.rev = +pref.get('rev') || 0; this.live = true; note('');
      App.render();
    } catch (e) {
      console.warn(e); this.live = false;
      note("Your saved data couldn't be opened. Close other copies of this app and reload. Private browsing can also block storage.");
    }
    clearTimeout(slow);
    return this.live;
  },
};
for (const kind of APP.collections) Data[kind] = [];
