/* Immersion (#/immersion). Ported from Hablemos 0.20.0 / Aklanon 0.8.0 (first made for Hanashimashō 1.1.0). Everything shown comes from
   window.IMMERSION (immersion/sources.js); every field except id, title and url is optional.
   Tabs (?tab=watch | listen | read | guide | captions | mine): the first three list the sources of the groups on that tab, filtered by
   level (state.settings.immLv; a source shows when its lv range includes the level) and by group (module scope). guide shows
   IMMERSION.guide: a contrast table (2 to 4 columns, headings in contrastHead) and word lists to listen for, linked to the dictionary.
   mine lists starred sources and shows only when something is starred. A Bible tab appears only if window.BIBLE_BOOKS exists.
   Saved in App.state.immersion, so the backup covers it: fav [ids], log {YYYY-MM-DD: minutes}, opened {id: YYYY-MM-DD}, heard {word: YYYY-MM-DD}.
   Look-up box: App.searchDict; hits found only through a word's root come under "Root word:". The typed term survives tab changes.
   Playback: "Play here" creates ONE youtube-nocookie iframe on tap (captions in state.settings.immCc); another Play replaces it, and Close
   or any route change removes it. No speaker buttons here: nothing on this page is recorded for the audio pack. */
(function () {
  const { esc, icons } = App;
  const V = App.views, S = () => App.state;
  const LN = (window.LANG && LANG.name) || 'Tagalog';
  const LVD = () => (window.IMMERSION && Array.isArray(IMMERSION.levels) && IMMERSION.levels.length ? IMMERSION.levels : ['A1', 'A2', 'B1', 'B2', 'Native']);
  let LV = LVD(), LV_SEG = ['All'].concat(LV);
  const LIST_TABS = [['watch', 'Watch'], ['listen', 'Listen'], ['read', 'Read']];
  const KIND = { youtube: 'YouTube', podcast: 'Podcast', radio: 'Radio', news: 'News', reader: 'Reading', site: 'Website', video: 'Video', facebook: 'Facebook' };
  const KIND_TAB = { youtube: 'watch', video: 'watch', podcast: 'listen', radio: 'listen', facebook: 'listen' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const YT = 'https://www.youtube-nocookie.com/embed/';
  const NEWTAB = '<span class="sr-only"> (opens in a new tab)</span>';
  const ext = (url, cls, label) => '<a class="' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + NEWTAB + '</a>';
  const crumb = (items) => '<div class="breadcrumb">' + items.map(([t, h]) => (h ? '<a href="' + h + '">' + esc(t) + '</a>' : esc(t))).join(' / ') + '</div>';

  /* ---------- Data (everything is read through these, so a replaced file in the same shape drives the page) ---------- */
  const D = () => (window.IMMERSION && typeof window.IMMERSION === 'object' ? window.IMMERSION : {});
  const arr = (k) => (Array.isArray(D()[k]) ? D()[k] : []);
  const groups = () => arr('groups').filter((g) => g && g.id && LIST_TABS.some((t) => t[0] === g.tab));
  const sources = () => arr('sources').filter((x) => x && x.id && x.title && /^https:\/\//i.test(x.url || ''));
  const captions = () => arr('captions').filter((c) => c && c.title);
  const tips = () => arr('tips').filter((t) => t && t.lv && t.text);
  const groupOf = (x) => groups().find((g) => g.id === x.g) || null;
  const tabOf = (x) => { const g = groupOf(x); return g ? g.tab : KIND_TAB[x.kind] || 'read'; };
  const ccList = () => { const c = arr('ccLangs').filter((x) => Array.isArray(x) && /^[a-z]{2,3}$/.test(x[0]) && x[1]); return c.length ? c : [['en', 'English']]; };
  const lookSite = () => { const l = D().lookup; return l && l.label && /^https:\/\//i.test(l.url || '') ? l : null; };
  const speaksText = (s) => { const m = D().speaks && typeof D().speaks === 'object' ? D().speaks : {}; return typeof m[s] === 'string' ? m[s] : ''; };

  const lvIdx = (v) => LV.indexOf(v);
  const range = (x) => { const a = Array.isArray(x.lv) ? x.lv : []; const lo = lvIdx(a[0]), hi = lvIdx(a[1] || a[0]); return lo < 0 ? null : [lo, hi < lo ? lo : hi]; };
  const atLevel = (x, lv) => { if (lv === 'All') return true; const r = range(x); return !r || (lvIdx(lv) >= r[0] && lvIdx(lv) <= r[1]); };
  const lvText = (x) => { const r = range(x); return !r ? '' : r[0] === r[1] ? LV[r[0]] : LV[r[0]] + '–' + LV[r[1]]; };
  const ccText = (cc) => ({ en: 'English captions', fil: 'Filipino captions', auto: 'Automatic captions', none: 'No captions' })[cc] || '';
  const checkedText = () => { const m = /^(\d{4})-(\d{2})$/.exec(String(D().checked || '')); return m && +m[2] >= 1 && +m[2] <= 12 ? MONTHS[+m[2] - 1] + ' ' + m[1] : String(D().checked || ''); };

  /* ---------- Saved state ---------- */
  const store = () => {
    const s = S(); if (!s.immersion || typeof s.immersion !== 'object') s.immersion = {};
    const m = s.immersion; if (!Array.isArray(m.fav)) m.fav = [];
    ['log', 'opened', 'heard'].forEach((k) => { if (!m[k] || typeof m[k] !== 'object' || Array.isArray(m[k])) m[k] = {}; });
    return m;
  };
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const shortDate = (k) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1].slice(0, 3) : ''; };
  const week = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return [dayKey(d), +(store().log[dayKey(d)] || 0), 'SMTWTFS'[d.getDay()]]; });
  const guide = () => (D().guide && typeof D().guide === 'object' ? D().guide : {});
  /* Entry whose headword is exactly this word (accents ignored, an exact spelling first). */
  const dictHit = (w) => { const l = App.byHead.get(App.flat(w)) || []; return l.find((e) => e.tl.toLowerCase() === String(w).toLowerCase()) || l[0] || null; };
  /* Dictionary hits for a typed word. root = true: nothing matched directly, so these are its root word(s). */
  const lookUp = (v) => {
    const all = App.searchDict(v), direct = all.filter((r) => !r.why);
    if (direct.length) return { root: false, hits: all };
    if (all.length) return { root: true, hits: all };
    const seen = new Set(), hits = [];
    App.findRoots(v).forEach((r) => App.searchDict(r, 'tl').filter((h) => !h.why).forEach((h) => { if (!seen.has(h.e.id)) { seen.add(h.e.id); hits.push(h); } }));
    return { root: true, hits };
  };
  const favIds = () => { const ids = new Set(sources().map((x) => x.id)); return store().fav.filter((id) => ids.has(id)); };
  const isFav = (id) => store().fav.includes(id);
  const ccPref = () => (ccList().some((c) => c[0] === S().settings.immCc) ? S().settings.immCc : ccList()[0][0]);
  const level = () => { LV = LVD(); LV_SEG = ['All'].concat(LV); return LV_SEG.includes(S().settings.immLv) ? S().settings.immLv : 'All'; };
  const online = () => navigator.onLine !== false;

  /* ---------- Module scope: kept across tab changes (the page is redrawn on every hash change) ---------- */
  let lookTerm = '', lookOpen = true, lookTimer = 0, cur = null;
  const grpSel = {};
  const lfOpen = new Set([0]);   // which Ear guide word lists are open

  /* ---------- Player ---------- */
  const ytUrl = (x) => {
    const y = x.yt && typeof x.yt === 'object' ? x.yt : {}, tail = 'cc_load_policy=1&cc_lang_pref=' + ccPref() + '&hl=' + ccPref() + '&rel=0&playsinline=1';
    if (typeof y.v === 'string' && /^[\w-]{6,20}$/.test(y.v)) return YT + y.v + '?' + tail;
    if (typeof y.list === 'string' && /^[\w-]{6,64}$/.test(y.list)) return YT.slice(0, -1) + '?listType=playlist&list=' + y.list + '&' + tail;   // the documented playlist form; a channel's uploads list is UU…
    return '';
  };
  const canPlay = (x) => x.kind === 'youtube' && !!ytUrl(x);
  function closePlayer() {
    document.querySelectorAll('.imm-player').forEach((p) => { const f = p.querySelector('iframe'); if (f) f.src = 'about:blank'; p.remove(); });
    document.querySelectorAll('[data-play][aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }
  function openPlayer(card, x, btn) {
    closePlayer();
    const slot = card.querySelector('.imm-slot'), url = ytUrl(x);
    if (!slot || !url) return;
    slot.innerHTML = '<div class="imm-player"><div class="imm-frame"><iframe src="' + esc(url) + '" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin" title="' + esc(x.title + ' on YouTube') + '"></iframe></div>' +
      '<div class="imm-pbar"><p class="small muted" style="margin:0">No captions? Tap CC on the player, or open the gear → Subtitles → Auto-translate → English. Not every video has captions. <a href="#/immersion?tab=captions">More caption tools</a></p>' +
      '<button type="button" class="btn" data-close>Close</button></div></div>';
    if (btn) btn.setAttribute('aria-expanded', 'true');
    slot.querySelector('[data-close]').onclick = () => { closePlayer(); if (btn && btn.isConnected) btn.focus(); };
  }
  // Leaving the page (or changing tab) removes the iframe so the sound stops.
  window.addEventListener('hashchange', closePlayer);

  /* ---------- One source ---------- */
  function card(x, showPlay) {
    const g = groupOf(x), lt = lvText(x), cc = ccText(x.cc), fav = isFav(x.id);
    const sp = speaksText(x.speaks);
    const pills = [lt ? '<span class="pill lv">' + esc(lt) + '</span>' : '', KIND[x.kind] ? '<span class="pill">' + esc(KIND[x.kind]) + '</span>' : '', sp ? '<span class="pill">' + esc(sp) + '</span>' : '',
      cc ? '<span class="pill">' + esc(cc) + '</span>' : '', x.geo ? '<span class="pill warn">' + esc(x.geo) + '</span>' : '',
      x.clin ? '<span class="pill good">Clinical</span>' : '', x.cost === 'free+paid' ? '<span class="pill">Free, some parts paid</span>' : ''].filter(Boolean).join('');
    return '<article class="card imm-src" data-src="' + esc(x.id) + '">' +
      '<div class="imm-top"><div class="imm-names"><h3 class="imm-t">' + esc(x.title) + '</h3>' + (x.native ? '<div class="tl imm-ja">' + esc(x.native) + '</div>' : '') +
      (cur && cur.tab === 'mine' && g ? '<div class="small muted">' + esc(g.title) + '</div>' : '') + '</div>' +
      '<button type="button" class="imm-star' + (fav ? ' on' : '') + '" data-star="' + esc(x.id) + '" aria-pressed="' + fav + '" aria-label="' + esc('Star ' + x.title) + '" title="' + (fav ? 'Starred' : 'Star') + '">' + (fav ? icons.starOn : icons.star) + '</button></div>' +
      (pills ? '<div class="imm-pills">' + pills + '</div>' : '') +
      (x.en ? '<p class="imm-en">' + esc(x.en) + '</p>' : '') +
      (x.tip ? '<p class="small imm-tip"><b>Tip:</b> ' + esc(x.tip) + '</p>' : '') +
      (store().opened[x.id] ? '<p class="small muted imm-seen">Last opened ' + esc(shortDate(store().opened[x.id])) + '</p>' : '') +
      '<div class="row imm-acts">' + (showPlay && canPlay(x) ? '<button type="button" class="btn primary" data-play="' + esc(x.id) + '" aria-expanded="false">' + (icons.play || icons.sound) + ' Play here</button>' : '') +
      ext(x.url, 'btn" data-open="' + esc(x.id), x.kind === 'youtube' ? 'Open on YouTube' : x.kind === 'facebook' ? 'Open on Facebook' : 'Open') + '</div><div class="imm-slot"></div></article>';
  }

  /* ---------- Page ---------- */
  V.immersion = (el, prm, q) => {
    q = q || {};
    closePlayer();
    App.onLeave = closePlayer;
    const capList = captions();
    level();
    const tab = ['watch', 'listen', 'read', 'guide', 'captions', 'mine'].includes(q.tab) ? q.tab : 'watch';
    cur = { el, tab };
    const email = (window.APP_META || {}).email;
    el.innerHTML = crumb([['Practice', '#/practice'], ['Immersion']]) + '<div id="imm-root"><h1>Immersion</h1>' +
      '<p class="muted">Real ' + esc(LN) + ' to watch, hear and read, sorted by level' + (window.BIBLE_BOOKS ? ', and a Bible with the English beside it' : '') + '. Star the sources you use and they collect under Mine.</p>' +
      (D().intro ? '<div class="notice info imm-intro">' + esc(D().intro) + '</div>' : '') +
      '<p class="small muted imm-net">These links open other sites and need internet.' + (sources().some(canPlay) ? ' “Play here” loads the video from YouTube, which then follows YouTube’s own privacy rules.' : '') + '</p>' +
      '<section class="card imm-log" aria-labelledby="immlogh"><div class="imm-logtop"><div><h2 id="immlogh" class="imm-t">Listening log</h2><p class="small muted" id="immlogsum" style="margin:2px 0 0"></p></div><div class="imm-bars" id="immbars" aria-hidden="true"></div></div>' +
      '<div class="row imm-logbtns"><span class="small muted">Add time:</span>' + [5, 10, 15, 30].map((m) => '<button type="button" class="btn sm" data-addmin="' + m + '">+' + m + ' min</button>').join('') + '<button type="button" class="btn sm ghost" data-undo hidden>Undo</button></div></section>' +
      '<details class="card imm-look"' + (lookOpen ? ' open' : '') + '><summary><b>Look up a word you hear</b></summary>' +
      '<p class="small muted" style="margin:8px 0">Heard a word? Type it as it sounds.</p>' +
      '<label class="sr-only" for="immq">Look up a word</label><input id="immq" class="input" type="search" placeholder="Type ' + esc(LN) + ' or English" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(lookTerm) + '">' +
      '<div id="immres" aria-live="polite"></div></details>' +
      '<div class="seg imm-seg imm-tabs" role="group" aria-label="Section" data-norj></div>' +
      '<div id="immbody"></div>' +
      '<p class="small muted imm-foot">' + (D().checked ? 'Links checked: ' + esc(checkedText()) + '. ' : '') +
      (email ? 'Found a dead link? <a href="mailto:' + esc(email) + '?subject=' + encodeURIComponent(((window.APP_META || {}).name || 'App') + ': dead link on the Immersion page') + '">Tell Dr. Navarro</a>.' : '') + '</p></div>';

    const root = el.querySelector('#imm-root');
    const mine = () => el.querySelector('#imm-root') === root;   // #view is shared by every page: act only while this markup is there

    /* Tabs (counts from the data; Mine only when something is starred) */
    const paintTabs = () => {
      const n = favIds().length, all = sources();
      const list = LIST_TABS.map(([k, t]) => [k, t + ' (' + all.filter((x) => tabOf(x) === k).length + ')'])
        .concat(guide().contrast || guide().listen ? [['guide', 'Ear guide']] : [], capList.length || tab === 'captions' ? [['captions', 'Captions']] : [], n || tab === 'mine' ? [['mine', 'Mine (' + n + ')']] : []);
      root.querySelector('.imm-tabs').innerHTML = (window.BIBLE_BOOKS ? '<a href="#/immersion/bible">Bible</a>' : '') + list.map(([k, t]) => '<a role="button" href="#/immersion?tab=' + k + '" class="' + (tab === k ? 'on' : '') + '"' + (tab === k ? ' aria-current="page"' : '') + '>' + esc(t) + '</a>').join('');
    };

    /* Look-up box */
    const res = root.querySelector('#immres'), inp = root.querySelector('#immq');
    const paintLook = () => {
      const v = lookTerm.trim();
      if (!v) { res.innerHTML = ''; return; }
      const found = lookUp(v), hits = found.hits.slice(0, 8);
      const site = lookSite();
      res.innerHTML = hits.length
        ? (found.root ? '<p class="small muted imm-roothd">Root word:</p>' : '') + '<ul class="imm-hits" data-norj>' + hits.map((r) => '<li><a class="imm-hit" href="#/dict/' + esc(r.e.id) + '"><span class="tl imm-hw">' + esc(r.e.tl) + '</span><span class="imm-gl">' + esc(r.e.en) + '</span>' + '</a></li>').join('') + '</ul>'
        : '<div class="imm-none"><p style="margin:0 0 8px">Nothing in this app’s dictionary for “' + esc(v) + '”. Try the root word (kumain → kain) or type it without the small words.</p>' + (site ? ext(site.url + encodeURIComponent(v), 'btn', 'Search ' + esc(site.label)) : '') + '</div>';
    };
    inp.addEventListener('input', () => {
      lookTerm = inp.value;
      clearTimeout(lookTimer);
      lookTimer = setTimeout(() => { if (mine() && inp.isConnected) paintLook(); }, 150);
    });
    root.querySelector('.imm-look').addEventListener('toggle', (ev) => { lookOpen = ev.target.open; });
    paintLook();

    /* Listening log */
    let lastAdd = 0;
    const paintLog = () => {
      const w = week(), tot = w.reduce((a, d) => a + d[1], 0), today = w[6][1], max = Math.max(30, ...w.map((d) => d[1]));
      let run = 0; for (let i = 6; i >= 0; i--) { if (w[i][1] > 0) run++; else if (i < 6) break; }
      root.querySelector('#immlogsum').textContent = 'Today ' + today + ' min · this week ' + tot + ' min' + (run > 1 ? ' · ' + run + ' days in a row' : '');
      root.querySelector('#immbars').innerHTML = w.map((d) => '<span title="' + esc(d[0] + ': ' + d[1] + ' min') + '"><i style="height:' + Math.max(d[1] ? 8 : 2, Math.round(d[1] / max * 100)) + '%"></i><b>' + d[2] + '</b></span>').join('');
      root.querySelector('[data-undo]').hidden = !lastAdd;
    };
    root.querySelectorAll('[data-addmin]').forEach((b) => (b.onclick = () => {
      if (!mine()) return;
      const m = +b.dataset.addmin, k = dayKey(), lg = store().log;
      lg[k] = Math.min(600, (+lg[k] || 0) + m); lastAdd = m;
      const keys = Object.keys(lg).sort(); keys.slice(0, Math.max(0, keys.length - 120)).forEach((x) => delete lg[x]);   // keep about four months
      App.activity(Math.min(10, m)); App.save(); paintLog(); App.toast('Logged ' + m + ' minutes of listening.');
    }));
    root.querySelector('[data-undo]').onclick = () => { if (!mine() || !lastAdd) return; const lg = store().log, k = dayKey(); lg[k] = Math.max(0, (+lg[k] || 0) - lastAdd); if (!lg[k]) delete lg[k]; lastAdd = 0; App.save(); paintLog(); };
    paintLog();

    /* Body */
    const body = root.querySelector('#immbody');
    const bindCards = (box) => {
      box.querySelectorAll('[data-star]').forEach((b) => (b.onclick = () => {
        if (!mine()) return;
        const st = store(), id = b.dataset.star, at = st.fav.indexOf(id);
        if (at >= 0) st.fav.splice(at, 1); else st.fav.push(id);
        App.save();
        const on = at < 0;
        App.toast(on ? 'Starred. It is under Mine.' : 'Star removed.');
        if (tab === 'mine') { paintTabs(); paintBody(); return; }
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? 'Starred' : 'Star'; b.innerHTML = on ? icons.starOn : icons.star;
        paintTabs();
      }));
      box.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', () => { store().opened[a.dataset.open] = dayKey(); App.save(); }));
      box.querySelectorAll('[data-play]').forEach((b) => (b.onclick = () => {
        if (!mine()) return;
        store().opened[b.dataset.play] = dayKey(); App.save();
        const x = sources().find((y) => y.id === b.dataset.play), c = b.closest('.imm-src');
        if (x && c) openPlayer(c, x, b);
      }));
    };
    const ccSwitch = () => ccList().length < 2 ? '' : '<div class="row imm-cc"><span class="small muted" id="immcclbl">Captions in:</span><div class="seg imm-seg" role="group" aria-labelledby="immcclbl" data-norj>' +
      ccList().map(([k, t]) => '<button type="button" data-cc="' + k + '" aria-pressed="' + (ccPref() === k) + '" class="' + (ccPref() === k ? 'on' : '') + '">' + esc(t) + '</button>').join('') + '</div></div>';
    const offNote = '<div class="notice imm-off" role="status">You are offline. “Play here” comes back when you are online again; the links need internet too.</div>';
    const bindCc = (box) => box.querySelectorAll('[data-cc]').forEach((b) => (b.onclick = () => {
      S().settings.immCc = b.dataset.cc; App.save();
      box.querySelectorAll('[data-cc]').forEach((x) => { const on = x.dataset.cc === ccPref(); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      const f = body.querySelector('.imm-player iframe'), c = f && f.closest('.imm-src'), x = c && sources().find((y) => y.id === c.dataset.src);
      if (f && x) f.src = ytUrl(x);   // the open video picks up the new caption language
    }));
    const listHTML = (list, showPlay) => list.map((x) => card(x, showPlay)).join('');

    function paintBody() {
      if (!mine()) return;
      closePlayer();
      const on = online();
      if (tab === 'guide') {
        const gd = guide(), heard = store().heard;
        const con = Array.isArray(gd.contrast) ? gd.contrast.filter((r) => Array.isArray(r) && r[0]) : [], head = Array.isArray(gd.contrastHead) ? gd.contrastHead : [];
        const cols = Math.min(4, Math.max(2, head.length, ...con.map((r) => r.length)));   // short rows are padded with empty cells
        const lists = Array.isArray(gd.listen) ? gd.listen.filter((l) => l && l.title && Array.isArray(l.words) && l.words.length) : [];
        body.innerHTML = (gd.intro ? '<p>' + esc(gd.intro) + '</p>' : '') +
          (con.length ? '<h2>' + esc(gd.contrastTitle || 'Compare') + '</h2>' + (gd.contrastNote ? '<p class="muted">' + esc(gd.contrastNote) + '</p>' : '') +
            '<div class="tablewrap"><table class="imm-con">' + (head.length ? '<thead><tr>' + Array.from({ length: cols }, (_, i) => '<th scope="col">' + esc(head[i] || '') + '</th>').join('') + '</tr></thead>' : '') + '<tbody>' +
            con.map((r) => { const e = dictHit(r[0]); return '<tr><td class="tl"><b>' + (e ? '<a href="#/dict/' + esc(e.id) + '">' + esc(r[0]) + '</a>' : esc(r[0])) + '</b></td>' + Array.from({ length: cols - 1 }, (_, i) => '<td>' + esc(r[i + 1] || '') + '</td>').join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '') +
          (lists.length ? '<h2>' + esc(gd.listenTitle || 'Listen for these words') + '</h2>' + (gd.listenNote ? '<p class="muted">' + esc(gd.listenNote) + '</p>' : '') +
            lists.map((l, li) => { const n = l.words.filter((w) => heard[w]).length;
              return '<details class="card imm-lf" data-lf="' + li + '"' + (lfOpen.has(li) ? ' open' : '') + '><summary><b>' + esc(l.title) + '</b> <span class="pill' + (n === l.words.length ? ' good' : '') + '">' + n + ' / ' + l.words.length + '</span></summary>' + (l.note ? '<p class="small muted">' + esc(l.note) + '</p>' : '') +
                '<ul class="imm-words">' + l.words.map((w) => { const e = dictHit(w), on = !!heard[w];
                  return '<li><button type="button" class="imm-heard' + (on ? ' on' : '') + '" data-heard="' + esc(w) + '" aria-pressed="' + on + '" aria-label="' + esc((on ? 'Heard: ' : 'Mark as heard: ') + w) + '">' + (on ? '✓' : '') + '</button>' +
                    '<span class="tl imm-w">' + (e ? '<a href="#/dict/' + esc(e.id) + '">' + esc(w) + '</a>' : esc(w)) + '</span><span class="imm-gl">' + esc(e ? e.en : '') + '</span></li>'; }).join('') + '</ul></details>'; }).join('') : '') +
          (Object.keys(heard).length ? '<p class="small muted">Ticks are saved on this device and in backups. <button type="button" class="btn sm ghost" data-clearheard>Clear ticks</button></p>' : '');
        body.querySelectorAll('[data-heard]').forEach((b) => (b.onclick = () => {
          if (!mine()) return; const w = b.dataset.heard, h = store().heard;
          if (h[w]) delete h[w]; else { h[w] = dayKey(); App.activity(1); }
          App.save(); paintBody();
        }));
        body.querySelectorAll('[data-lf]').forEach((d) => d.addEventListener('toggle', () => { const i = +d.dataset.lf; if (d.open) lfOpen.add(i); else lfOpen.delete(i); }));
        const cl = body.querySelector('[data-clearheard]');
        if (cl) cl.onclick = () => { if (!mine()) return; store().heard = {}; App.save(); paintBody(); };
        return;
      }
      if (tab === 'captions') {
        body.innerHTML = '<p>The app cannot translate speech itself. These free tools can help.</p>' + (D().summary ? '<div class="notice info">' + esc(D().summary) + '</div>' : '') +
          (capList.length ? '<div class="stack">' + capList.map((c) => '<article class="card imm-capcard">' + (c.device ? '<span class="eyebrow">' + esc(c.device) + '</span>' : '') + '<h3 class="imm-t">' + esc(c.title) + '</h3>' +
            (Array.isArray(c.steps) && c.steps.length ? '<ol class="imm-steps">' + c.steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '') +
            (c.note ? '<p class="small muted" style="margin:0">' + esc(c.note) + '</p>' : '') +
            (c.link && c.link.url && /^https:\/\//i.test(c.link.url) ? '<div class="row" style="margin-top:10px">' + ext(c.link.url, 'btn', esc(c.link.label || 'Official help')) + '</div>' : '') + '</article>').join('') + '</div>'
            : '<div class="notice info">The caption guide arrives with the next data update.</div>');
        return;
      }
      if (tab === 'mine') {
        const ids = favIds(), list = ids.map((id) => sources().find((x) => x.id === id)).filter(Boolean);
        body.innerHTML = list.length
          ? (list.some(canPlay) ? (on ? ccSwitch() : offNote) : '') + '<div class="stack imm-list">' + listHTML(list, on) + '</div>'
          : '<div class="notice info">No starred sources yet. Tap the star on a source to keep it here.</div>';
        bindCards(body); bindCc(body);
        return;
      }
      const lv = level(), all = sources().filter((x) => tabOf(x) === tab), atLv = all.filter((x) => atLevel(x, lv));
      const known = new Set(groups().map((g) => g.id));
      const gs = groups().filter((g) => g.tab === tab).concat(atLv.some((x) => !known.has(x.g)) ? [{ id: '_other', title: 'Other', note: '' }] : []);
      const gOf = (x) => (known.has(x.g) ? x.g : '_other');
      const gShown = gs.filter((g) => atLv.some((x) => gOf(x) === g.id));
      const g = grpSel[tab] && gShown.some((x) => x.id === grpSel[tab]) ? grpSel[tab] : 'all';
      const pool = atLv.filter((x) => g === 'all' || gOf(x) === g);
      const tip = lv !== 'All' && tips().find((t) => t.lv === lv);
      const tabName = LIST_TABS.find((t) => t[0] === tab)[1].toLowerCase();
      body.innerHTML = '<div class="stack imm-filters"><div class="seg imm-seg" role="group" aria-label="Level" data-norj>' + LV_SEG.map((k) => '<button type="button" data-ilv="' + k + '" aria-pressed="' + (lv === k) + '" class="' + (lv === k ? 'on' : '') + '">' + k + '</button>').join('') + '</div>' +
        (gShown.length > 1 || g !== 'all' ? '<label class="small muted" for="immgroup">Group</label><select class="input" id="immgroup"><option value="all">All groups (' + atLv.length + ')</option>' +
          gShown.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === g ? ' selected' : '') + '>' + esc(x.title) + ' (' + atLv.filter((y) => gOf(y) === x.id).length + ')</option>').join('') + '</select>' : '') + '</div>' +
        (tip ? '<div class="notice info imm-tipbox"><b>How to use this at the ' + esc(lv) + ' level</b><p style="margin:4px 0 0">' + esc(tip.text) + '</p></div>' : '') +
        (pool.some(canPlay) ? (on ? ccSwitch() : offNote) : '') +
        (!all.length ? '<div class="notice info">No ' + tabName + ' sources yet. They arrive with the next data update.</div>'
          : !pool.length ? '<div class="notice info">Nothing here at ' + esc(lv) + ' yet. <button type="button" class="btn" data-ilv="All" style="margin-left:6px">Show all levels</button></div>'
          : gs.filter((x) => pool.some((y) => gOf(y) === x.id)).map((x) => '<h2>' + esc(x.title) + '</h2>' + (x.note ? '<p class="muted">' + esc(x.note) + '</p>' : '') +
            '<div class="stack imm-list">' + listHTML(pool.filter((y) => gOf(y) === x.id), on) + '</div>').join(''));
      body.querySelectorAll('[data-ilv]').forEach((b) => (b.onclick = () => { if (!mine()) return; S().settings.immLv = b.dataset.ilv; App.save(); paintBody(); }));
      const sel = body.querySelector('#immgroup');
      if (sel) sel.onchange = () => { if (!mine()) return; grpSel[tab] = sel.value; paintBody(); };
      bindCards(body); bindCc(body);
    }
    cur.repaint = paintBody;
    paintTabs();
    paintBody();
  };
  // Going on or offline swaps the Play buttons and the offline notice.
  const netChange = () => { if (cur && cur.el.querySelector('#imm-root') && cur.repaint) cur.repaint(); };
  window.addEventListener('online', netChange);
  window.addEventListener('offline', netChange);
})();
