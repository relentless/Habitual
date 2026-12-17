# Habitual

Track good and bad habits, and see how they balance out.

It's a static, installable web app that works offline. It has no server, account, build step or third-party requests. Made with the [SimpleApp Agent Framework](https://github.com/relentless/SimpleApp-Agent-Framework).

| File | Role |
|---|---|
| `index.html`, `style.css`, `app.js` | This app's screens and behaviour |
| `config.js` | Name, version, storage prefix, kinds of record, and files to keep offline |
| `shared/` | Storage, backup and helpers from the framework. Fix problems there first, then copy the folder across |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and installing |

## How it works

- Each habit has one fixed level, from very good (+3) to very bad (−3).
- Each tap logs one instance, with the time. Several in a day add up.
- Good instances stack above the line and bad ones hang below it, by day, week or month. The shaded band is the average of good minus bad per bar, for what's showing. If they're exactly even, the centre line is dashed. The band is magnified near the line, so read it for direction, not as an exact height.
- Colour shows the level: deeper green is better, deeper red is worse. Each habit has two buttons: the plus logs one, and the name shows only that habit on the chart, hiding the others, without moving the line or the scale.
- Alternate weeks, months and quarters are shaded and named. A week belongs to the month its Monday is in.
- Scores are worked out from the habit's current level, never stored, so changing a level rescores the past as well.

A record is a habit: `{ id, name, level, off, entries: [{ id, d, t }] }`. `d` is the local date. `t` is when it was logged, or 0 if it was added to a past day. `off` means it's no longer tracked.

## Data

Records stay in the browser's IndexedDB on the device that entered them. They are never uploaded and aren't in this repo. **Back up** saves them to a folder after every change (Chrome 132+), or by hand in any browser. Clearing the browser's data deletes them, so keep a backup.

## Hosting

**Settings > Pages > Deploy from a branch**, then `main` and `/ (root)`. A pushed change appears the next time the app is opened with a connection.

Run it locally with `python3 -m http.server`, then open `http://localhost:8000`.
