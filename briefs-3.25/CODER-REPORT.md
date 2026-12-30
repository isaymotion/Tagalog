# Immersion page: coder report

Commit af88de36c1744be61fca7dee3ed820059637489d on `wip-3.25.0` in /home/claude/tl-imm. Not pushed; no version bookkeeping done.

## Files
- New: js/immersion.js, immersion/sources.js (placeholder data).
- Edited: index.html, sw.js (FILES only), js/app.js (route, TITLES, NAV, BLURB, MORE_KEYS, Practice tile), js/core.js (search Page row; `immersion` added to defaults()), data/strings.js (nav.immersion; Tagalog draft "Paglulubog sa wika" needs her check), data/howto.js (topic `immersion`, 5 look-only steps), css/style.css, offline-files.json.
- Tests, uncommitted, in /home/claude/tl-devtools/tests: data_check_ext_immersion.js, smoke_ext_immersion.py.

## Names adapted
- Search: `App.searchDict(q, dir)` returns `[{ e, s, why }]`; `e` = `{ id, tl, en, ... }`. Word page: `#/dict/<id>` (ids `d<n>`).
- searchDict already tries root words for 4+ letters and marks those hits `why: 'root: x'`. If every hit is a root hit, they show under "Root word:". If there are no hits at all, the page tries `App.findRoots` itself.
- Exact headword links: `App.byHead` + `App.flat` (accents, hyphens and spaces ignored; an exact spelling wins).
- There is no `icons.play` in this app, so Play here shows `icons.sound`.
- Menu: Learn group, right after Listen and reply, `icons.ear` (Listening uses the same icon).
- Backup: exports the whole `usaptayo.v1` value and import keeps extra keys, so `state.immersion` is covered (tested through App.importState).

## offline-files.json
No generator in the repo. After the version bump, and again after any file change:
`python3 /root/.claude/skills/synced/*/isaymotion-app-design/scripts/make_offline_list.py /home/claude/tl-imm`
It is regenerated in this commit but still says cache usaptayo-3.24.0, so it must be rerun after the bump and after the real sources.js.

## Data shape (immersion/sources.js)
- Top level: checked 'YYYY-MM', lang, levels[], ccLangs[[code,label]], speaks{key:label}, lookup{label,url} (the typed word is appended to url), intro, summary, groups[], sources[], captions[], tips[], guide{}
- group: { id, tab: watch|listen|read, title, note? }
- source: { id 'im-NNN', g, kind: youtube|video|podcast|radio|news|reader|site|facebook, title, native?, url, lv?: [from, to?], speaks?, cc?: en|fil|auto|none, geo?, cost?: 'free'|'free+paid', clin?, en?, tip?, yt?: { v } or { list } }. The Tagalog title field is `native` (Aklanon used `akl`).
- caption: { device?, title, steps[], note?, link?: { label, url } }
- tip: { lv, text }
- guide: { intro?, contrastTitle?, contrastNote?, contrastHead?: [2-4 headings], contrast: [[headword, up to 3 more cells]], listenTitle?, listenNote?, listen: [{ title, note?, words[] }] }. New fields: contrastTitle, contrastHead, listenTitle.

## Results
- data_check on tl-imm: DATA OK (immSources 3, immGroups 3, immCaptions 1).
- Immersion smoke ext, alone, desktop and phone: EXT OK. Runner: python3 /home/claude/work/imm/run_ext.py <url>. Full smoke NOT run.
- check_sw PASS. check_howto PASS (11 tours, 5 sizes). check_design.py not run.
- Looked at screenshots at 390 px, 125% text, light and dark, and all 12 colour themes in both modes: no overflow, tabs wrap, star reachable. They are in /home/claude/work/imm/shots.
- Untouched main (3.24.0): the only data_check failure is my new ext reporting that immersion/sources.js is missing, which is expected there. The older data checks pass. The older smoke tests were not run on main.

## Unsure / to check
- Placeholder lookup.url (https://www.tagalog.com/dictionary/#) is unverified. Replace it with a checked search address.
- The Play here test uses a stubbed YouTube page. Real playback was not tested.
- Undo on the log removes the minutes, not the XP or streak day already given (same as Aklanon).
- The CSS block keeps one fixed colour from the original: #000 behind the video.
- The data check wants yt.v to be 11 characters and yt.list to start with PL, UU, OL or FL. Widen it if a real playlist differs.
