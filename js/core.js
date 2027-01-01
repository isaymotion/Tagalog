/* Core: storage, data indexes, root-word stemmer, search, spaced repetition, speech. */
(function () {
  const App = (window.App = {});

  /* ---------- Utilities ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").trim();
  const flat = (s) => norm(s).replace(/[-'\s.,!?¿¡"():;…]/g, ''); // compact form for matching
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  Object.assign(App, { esc, norm, flat, shuffle, pick, today });

  /* ---------- Storage ---------- */
  const KEY = 'usaptayo.v1';
  const defaults = () => ({
    settings: { theme: 'system', textSize: '100', register: 'f', voice: '', voiceSource: 'pack', rate: 0.85, cardDir: 'tl-en', newPerDay: 20 },
    srs: {}, mistakes: [], newToday: { date: '', n: 0 },
    done: { lessons: {}, reading: {}, listening: {}, cases: {}, dialogues: {}, sections: {}, drills: {} },
    immersion: { fav: [], log: {}, opened: {}, heard: {} },
    streak: { last: '', count: 0, best: 0, days: [] },
    stats: { reviews: 0, correct: 0, answered: 0 }, xp: 0, level: '', seenVersion: ''
  });
  let state;
  try { state = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { state = defaults(); }
  state.settings = Object.assign(defaults().settings, state.settings || {});
  state.done = Object.assign(defaults().done, state.done || {});
  // v2.2.0: the Depression and Mania phrase sections were reordered around SIGECAPS and DIGFAST.
  // Move saved flashcard progress and mistakes to the new indexes once.
  (function () {
    if (state.migratedMoodV2) return;
    const map = { depression: { 3: 7, 4: 5, 5: 5, 6: 6, 7: 11, 8: 9, 9: 10, 10: 8, 11: 8, 12: 12, 13: 14, 14: 3, 15: 15, 16: 4 }, mania: { 1: 8, 2: 1, 3: 6, 4: 9, 5: 7, 6: 5, 7: 4, 8: 10 } };
    const move = (id) => { const m = /^p:(depression|mania):(\d+)$/.exec(id); if (!m) return id; const to = map[m[1]][+m[2]]; return to == null ? id : 'p:' + m[1] + ':' + to; };
    const srs = {}; Object.keys(state.srs || {}).forEach((k) => { const nk = move(k); if (!srs[nk] || (state.srs[k].due || 0) < (srs[nk].due || 0)) srs[nk] = state.srs[k]; });
    state.srs = srs;
    state.mistakes = [...new Set((state.mistakes || []).map(move))];
    state.migratedMoodV2 = true;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  })();
  App.state = state;
  App.save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } };
  App.reset = () => { state = App.state = defaults(); App.save(); };
  App.importState = (obj) => { App.state = state = Object.assign(defaults(), obj); state.settings = Object.assign(defaults().settings, obj.settings || {}); App.save(); };

  // Activity: streaks and XP
  App.activity = (xp) => {
    const t = today();
    if (state.streak.last !== t) {
      const gap = state.streak.last ? dayDiff(state.streak.last, t) : 99;
      state.streak.count = gap === 1 ? state.streak.count + 1 : 1;
      state.streak.best = Math.max(state.streak.best, state.streak.count);
      state.streak.last = t;
      state.streak.days = (state.streak.days || []).concat(t).slice(-120);
    }
    state.xp += xp || 0;
    App.save();
  };
  App.streakNow = () => {
    if (!state.streak.last) return 0;
    return dayDiff(state.streak.last, today()) <= 1 ? state.streak.count : 0;
  };
  App.recordAnswer = (correct, cardId) => {
    state.stats.answered++;
    if (correct) state.stats.correct++;
    if (!correct && cardId && !state.mistakes.includes(cardId)) state.mistakes.push(cardId);
    if (correct && cardId && state.srs[cardId] && state.srs[cardId].r >= 3) state.mistakes = state.mistakes.filter((x) => x !== cardId);
    App.activity(correct ? 5 : 1);
  };

  /* ---------- Dictionary ---------- */
  const POS = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', pron: 'pronoun', part: 'particle', conj: 'conjunction', prep: 'preposition', interj: 'interjection', num: 'number', phr: 'phrase' };
  App.POS = POS;
  const seen = new Map();
  const DICT = [];
  const readDict = (raw) => (raw || []).join('\n').split('\n').forEach((line) => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const [tl, en, pos, cat, root, note] = line.split('|').map((s) => (s || '').trim());
    if (!tl || !en) return;
    const k = flat(tl) + '|' + norm(en);
    if (seen.has(k)) return;
    seen.set(k, 1);
    DICT.push({ id: 'd' + DICT.length, tl, en, pos: pos || '', cat: cat || 'other', root: root || '', note: note || '', ftl: flat(tl), nen: norm(en) });
  });
  // Flashcard progress is saved under these ids, so they must never move. The first four dictionary files
  // (DICT_RAW) keep the ids they have always had: their position in the A to Z list of those files alone.
  // Words added since 3.7.0 live in DICT_RAW2 (js/data/dict-themes.js) and are numbered after them in file
  // order: append only. The list is sorted A to Z again for display once every id is fixed.
  readDict(window.DICT_RAW);
  DICT.sort((a, b) => a.ftl.localeCompare(b.ftl));
  DICT.forEach((e, i) => (e.id = 'd' + i));
  App.DICT_LEGACY = DICT.length;
  readDict(window.DICT_RAW2);
  DICT.sort((a, b) => a.ftl.localeCompare(b.ftl));
  App.DICT = DICT;
  App.dictById = Object.fromEntries(DICT.map((e) => [e.id, e]));

  // Root index: root → entries; headword → entries
  const byRoot = new Map(), byHead = new Map();
  DICT.forEach((e) => {
    const r = flat(e.root || ''), h = e.ftl;
    if (r) { if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r).push(e); }
    if (!byHead.has(h)) byHead.set(h, []); byHead.get(h).push(e);
  });
  (window.VERBS || []).forEach((v) => { const r = flat(v.r); if (!byRoot.has(r)) byRoot.set(r, []); });
  App.byRoot = byRoot; App.byHead = byHead;

  // 3.15.0: one example sentence per dictionary word (window.DICT_EX, js/data/examples-*.js): rows
  // [key, sentence, english, form?], key = 'tagalog|english' (the first two fields of the dictionary line; readDict only
  // trims them, so e.tl + '|' + e.en is the same text). Indexed on first use; the first row for a key wins; malformed rows
  // are skipped. form = the word as it appears in the sentence (row[3], else the first alternative of the headword).
  // Stigmatizing words never get an example. Search does not index these sentences.
  let exIdx = null, exN = null;
  const exIndex = () => {
    if (exIdx) return exIdx;
    exIdx = new Map();
    (Array.isArray(window.DICT_EX) ? window.DICT_EX : []).forEach((x) => {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || typeof x[1] !== 'string' || typeof x[2] !== 'string' || !x[1].trim() || !x[2].trim() || exIdx.has(x[0])) return;
      exIdx.set(x[0], x);
    });
    return exIdx;
  };
  App.exampleOf = (e) => {
    const x = e && e.cat !== 'stigma' && exIndex().get(e.tl + '|' + e.en);
    if (!x) return null;
    return { tl: x[1].trim(), en: x[2].trim(), form: (typeof x[3] === 'string' && x[3].trim()) || e.tl.split(' / ')[0].trim() };
  };
  App.exampleCount = () => (exN != null ? exN : (exN = DICT.filter((e) => App.exampleOf(e)).length)); // dictionary words that have one
  // Where the form stands in the sentence as a whole word (case-insensitive; letters, digits and hyphens join a word):
  // [start, end, linkerEnd] of the first match, or null. The form may carry the linker (-ng after a vowel, -g after n:
  // "tatlumpung araw", "nakaraang buwan"), used only when the bare form is not there; linkerEnd then includes it.
  const WCH = /[a-zA-Z0-9\u00f1\u00d1\u00c0-\u024f-]/;
  App.exampleFind = (s, form) => {
    s = String(s || ''); const f = String(form || '').toLowerCase(), low = s.toLowerCase();
    if (!f) return null;
    const free = (k) => k >= s.length || !WCH.test(s[k]);
    let lk = null;
    for (let i = low.indexOf(f); i >= 0; i = low.indexOf(f, i + 1)) {
      const j = i + f.length;
      if (i > 0 && WCH.test(s[i - 1])) continue;
      if (free(j)) return [i, j, j];
      const L = /[aeiou]$/.test(f) ? 'ng' : /n$/.test(f) ? 'g' : '';
      if (!lk && L && low.slice(j, j + L.length) === L && free(j + L.length)) lk = [i, j, j + L.length];
    }
    return lk;
  };
  // The sentence as HTML with the form marked (<mark class="exw">); no mark when the form is not found.
  App.exampleMarked = (ex) => {
    const r = App.exampleFind(ex.tl, ex.form);
    return r ? esc(ex.tl.slice(0, r[0])) + '<mark class="exw">' + esc(ex.tl.slice(r[0], r[2])) + '</mark>' + esc(ex.tl.slice(r[2])) : esc(ex.tl);
  };

  App.CATS = {
    basics: 'Basics & greetings', particles: 'Particles', grammar: 'Grammar words', pronouns: 'Pronouns', questions: 'Question words',
    numbers: 'Numbers', time: 'Time & dates', colors: 'Colors', people: 'People', family: 'Family & kinship', body: 'Body',
    food: 'Food & drink', home: 'Home', money: 'Money & shopping', work: 'Work', places: 'Places', nature: 'Nature & weather',
    clothing: 'Clothing', school: 'School', tech: 'Phones & internet', travel: 'Getting around', adjectives: 'Describing words', modals: 'Want, need, can', verbs: 'Common verbs',
    emotions: 'Emotions & values', beliefs: 'Faith & folk beliefs', health: 'Health & illness', mind: 'Mind & perception',
    routine: 'Daily routine & sleep', civic: 'Barangay, papers & the law',
    risk: 'Risk & safety (clinical)', substance: 'Alcohol & substances', stigma: 'Stigmatizing words (recognize, avoid)', clinical: 'Clinical terms'
  };

  /* ---------- Root-word stemmer ----------
     Strips common Tagalog prefixes, infixes, suffixes, and reduplication,
     then keeps candidates that exist as a root or headword in the dictionary. */
  const PREFIXES = ['nakikipag', 'makikipag', 'pinakama', 'pinaka', 'napaka', 'nakakapag', 'makakapag', 'nakaka', 'makaka', 'nakapag', 'makapag', 'ipinag', 'pinag', 'ipag', 'pagka', 'pagpa', 'ipina', 'ipa', 'magpa', 'nagpa', 'mapa', 'napa', 'nag', 'mag', 'pag', 'nang', 'mang', 'pang', 'nam', 'mam', 'pam', 'naka', 'maka', 'nai', 'mai', 'ika', 'ka', 'na', 'ma', 'pa', 'i'];
  const SUFFIXES = ['han', 'hin', 'nan', 'an', 'in'];
  const isV = (c) => /[aeiou]/.test(c);
  function variants(w) {
    const out = new Set();
    for (const p of PREFIXES) if (w.startsWith(p) && w.length - p.length >= 3) out.add(w.slice(p.length));
    for (const s of SUFFIXES) if (w.endsWith(s) && w.length - s.length >= 3) {
      let r = w.slice(0, -s.length);
      out.add(r);
      // inumin → inom, tulungan → tulong
      const m = r.match(/^(.*)u([^aeiou]*)$/); if (m) out.add(m[1] + 'o' + m[2]);
      if (r.endsWith('r')) out.add(r.slice(0, -1) + 'd'); // bayaran → bayad
      if (s === 'hin' || s === 'han') { const m2 = r.match(/^(.*)u$/); if (m2) out.add(m2[1] + 'o'); }
    }
    // infixes -um- / -in- after the first consonant; or as prefix before vowels
    if (w.length > 4 && !isV(w[0]) && (w.slice(1, 3) === 'um' || w.slice(1, 3) === 'in')) out.add(w[0] + w.slice(3));
    if (w.length > 4 && (w.startsWith('um') || w.startsWith('in')) && isV(w[2])) out.add(w.slice(2));
    if (w.startsWith('ni') && w.length > 4) out.add(w.slice(2)); // niluto → luto
    // partial reduplication: kakain → kain, iinom → inom, nililinis → linis
    if (w.length > 4) {
      if (isV(w[0]) && w[0] === w[1]) out.add(w.slice(1));
      if (!isV(w[0]) && isV(w[1]) && w.slice(0, 2) === w.slice(2, 4)) out.add(w.slice(2));
    }
    // full reduplication: paulit-ulit / dahandahan
    const half = w.length / 2;
    if (Number.isInteger(half) && w.slice(0, half) === w.slice(half)) out.add(w.slice(0, half));
    return out;
  }
  App.findRoots = (word) => {
    const w0 = flat(word);
    if (!w0) return [];
    const found = new Set(), seenW = new Set([w0]);
    let frontier = [w0];
    for (let depth = 0; depth < 4 && frontier.length; depth++) {
      const next = [];
      for (const w of frontier) for (const v of variants(w)) {
        if (seenW.has(v)) continue; seenW.add(v);
        if (byRoot.has(v) || (byHead.has(v) && v.length >= 4)) found.add(v);
        next.push(v);
      }
      frontier = next;
    }
    if (byRoot.has(w0)) found.add(w0);
    return [...found];
  };

  /* ---------- Search ---------- */
  function score(hay, q) {
    if (!hay) return 0;
    if (hay === q) return 100;
    if (hay.startsWith(q)) return 70;
    const re = new RegExp('(^|[^a-z])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (re.test(hay)) return 50;
    if (hay.includes(q)) return 25;
    return 0;
  }
  App.searchDict = (q, dir) => {
    const nq = norm(q), fq = flat(q);
    if (!nq) return [];
    const res = new Map();
    const add = (e, s, why) => { const cur = res.get(e.id); if (!cur || cur.s < s) res.set(e.id, { e, s, why }); };
    for (const e of DICT) {
      if (dir !== 'en') { const s = Math.max(score(e.ftl, fq), score(norm(e.tl), nq)); if (s) add(e, s + 5, ''); }
      if (dir !== 'tl') { const s = score(e.nen, nq); if (s) add(e, s, ''); }
    }
    if (dir !== 'en' && fq.length >= 4) {
      for (const r of App.findRoots(q)) {
        const why = 'root: ' + r;
        (byRoot.get(r) || []).forEach((e) => add(e, e.pos === 'v' ? 63 : 60, why));
        (byHead.get(r) || []).forEach((e) => add(e, 65, why));
      }
    }
    return [...res.values()].sort((a, b) => b.s - a.s || a.e.tl.length - b.e.tl.length);
  };

  // Universal index of everything else
  const IDX = [];
  const push = (type, title, sub, text, route) => IDX.push({ type, title, sub, text: norm(title + ' ' + sub + ' ' + text), route });
  (window.LESSONS || []).forEach((l) => push('Lesson', l.title, l.summary, l.body.replace(/<[^>]+>/g, ' '), '#/lessons/' + l.id));
  (window.READING || []).forEach((r) => push('Reading', r.title, r.titleEn, r.tl.join(' ') + ' ' + r.en.join(' '), '#/reading/' + r.id));
  (window.LISTENING || []).forEach((x) => push('Listening', x.title, x.titleEn + ' · ' + x.kind, x.setting, '#/listen/' + x.id)); // the transcript is left out so a search does not give the answers away
  (window.DIALOGUES || []).forEach((d) => push('Dialogue', d.title, d.level, d.lines.map((l) => l[1] + ' ' + l[2]).join(' '), '#/speak/' + d.id));
  (window.PSYCH_SECTIONS || []).forEach((s) => {
    push('Psychiatry', s.title, s.group, s.intro, '#/psych/s/' + s.id);
    s.phrases.forEach((p, i) => push('Phrase', p.f, p.en, (p.c || '') + ' ' + (p.n || ''), '#/psych/s/' + s.id + '?p=' + i));
  });
  (window.PSYCH_CASES || []).forEach((c) => push('Case', c.title, c.setting, '', '#/psych/case/' + c.id));
  (window.WORD_FALSE_FRIENDS || []).forEach((x) => push('False friend', x.tl, x.en, x.src + ' ' + x.srcEn + ' ' + (x.note || ''), '#/words?tab=look'));
  (window.WORD_STRESS || []).forEach((x) => push('Stress pair', x.w, x.a.en + ' / ' + x.b.en, '', '#/words?tab=str'));
  (window.WORD_FAMILIES || []).forEach((f) => push('Word family', f.r, f.en, f.forms.map((x) => x[0] + ' ' + x[1]).join(' '), '#/words?r=' + encodeURIComponent(f.r)));
  (window.VERBS || []).forEach((v) => push('Verb', v.r, v.en, (v.ex || '') + ' ' + ((window.VERB_SENTENCES || {})[v.r] || []).map((s) => s[0] + ' ' + s[1]).join(' '), '#/verbs/' + v.r));
  // 3.10.0: picture sets (title, intro, the words and their glosses), sign groups and machine panels.
  (Array.isArray(window.PICTURE_SETS) ? window.PICTURE_SETS : []).forEach((x) => { if (x && x.id) push('Picture', x.title || x.id, x.intro || '', (x.parts || []).map((pt) => (pt && (pt.w || '') + ' ' + (pt.en || '')) || '').join(' '), '#/pictures/' + x.id); });
  { const sg = window.SIGNS || {}; (sg.groups || []).forEach((g) => { if (g && g.id) push('Signs', g.title || g.id, g.note || '', (sg.signs || []).filter((x) => x && x.g === g.id).map((x) => (x.tl || '') + ' ' + (x.en || '')).join(' '), '#/signs?tab=learn&g=' + encodeURIComponent(g.id)); }); }
  (Array.isArray(window.SIGN_PANELS) ? window.SIGN_PANELS : []).forEach((x) => { if (x && x.id) push('Panel', x.title || x.id, x.note || '', (x.tasks || []).map((t) => (t && (t.q || '') + ' ' + (t.en || '')) || '').join(' '), '#/signs?tab=panels&p=' + encodeURIComponent(x.id)); });
  [['Picture words: learn words from pictures', '#/pictures'], ['Body map: where does it hurt?', '#/pictures/bodymap'], ['Signs and buttons: signs, labels and machine panels', '#/signs'], ['Flashcards', '#/flash'], ['Verb trainer', '#/verbs'], ['Panlapi affix trainer', '#/affixes'], ['Grammar drills', '#/drills'], ['Vocabulary practice: word games', '#/vocab'], ['Match the pairs (vocabulary)', '#/vocab/match'], ['Opposites (vocabulary)', '#/vocab/opp'], ['What goes with it? Words that go together (collocations)', '#/vocab/col'], ['Odd one out (vocabulary)', '#/vocab/odd'], ['Type the word (vocabulary)', '#/vocab/type'], ['Hear the word (vocabulary listening)', '#/vocab/hear'], ['In context (vocabulary): fill the gap in example sentences', '#/vocab/context'], ['Picture (vocabulary): see the picture, choose the word', '#/vocab/picture'], ['Guess the meaning from the parts (affixes)', '#/vocab/affix'], ['Choose the marker drill (ang, ng, sa)', '#/drills/markers'], ['Build the sentence drill (word order)', '#/drills/build'], ['Formal or everyday drill (register)', '#/drills/switch'], ['Find the root drill', '#/drills/roots'], ['Word families drill', '#/drills/families'], ['Numbers, times and doses dictation drill', '#/drills/dictation'], ['Say it in Tagalog translation drill (typed)', '#/drills/translate'], ['Daily mix (5-minute mixed review)', '#/daily'], ['Switch the focus drill (actor and object focus)', '#/drills/focus'], ['Find the mistake drill', '#/drills/errors'], ['Same spelling, different stress drill', '#/drills/stress'], ['Choose the aspect drill (completed, ongoing, future)', '#/drills/aspect'], ['Na, -ng or nothing? Linker drill', '#/drills/linker'], ['Choose the small word drill (na, pa, lang, muna, pala)', '#/drills/particle'], ['Ako, ko or akin? Pronoun drill', '#/drills/pronoun'], ['Choose the question word drill', '#/drills/qword'], ['Hindi, wala or huwag? Negation drill', '#/drills/negation'], ['Change the sentence drill (question, negative, respectful, time)', '#/drills/change'], ['Practise a lesson: gap sentences for each lesson and unit', '#/drills/lessongaps'], ['Listen and reply: hear a line, choose the natural reply', '#/reply'], ['Immersion: videos, podcasts, reading, captions, listening log', '#/immersion'], ['Stress pairs: one spelling, two words', '#/words?tab=str'], ['Spanish and English words: false friends and look-alikes', '#/words?tab=look'], ['Word families', '#/words'], ['Mild to strong: words for feelings', '#/words?tab=lad'], ['Deep, everyday and Taglish words', '#/words?tab=syn'], ['Panlapi handout (print)', '#/affixes/handout'], ['Verb handout (print)', '#/verbs/handout'], ['Lesson handout (print)', '#/lessons/handout'], ['Reading handout (print)', '#/reading/handout'], ['Dialogue handout (print)', '#/speak/handout'], ['Listening handout (print)', '#/listen/handout'], ['Drills handout (print): grammar worksheet with answer key', '#/drills/handout'], ['Placement test', '#/placement'], ['Progress', '#/progress'], ['Settings', '#/settings'], ["What's New", '#/new'], ['About', '#/about'], ['Dictionary', '#/dict'], ['Interpretation drill', '#/psych/interp'], ['Listening drill', '#/psych/listen'], ['Point board (Ituro): patient points to the answer', '#/psych/point'], ['De-escalation checklist', '#/psych/deesc'], ['Discharge assessment', '#/psych/discharge'], ['Discharge practice cases', '#/psych/dcases'], ['Admission MSE practice', '#/psych/mcases'], ['Printable handout', '#/psych/handout'], ['Mood episode checker', '#/psych/mood'], ['Substance use screener', '#/psych/sud'], ['Withdrawal and agitation', '#/psych/withdrawal'], ['MSE interviewer sheet', '#/psych/mse-sheet'], ['Practice', '#/practice'], ['Psychiatry cases', '#/psych?tab=cases'], ['Ward tools', '#/psych?tab=tools'], ['Print', '#/psych?tab=print'], ['Lessons', '#/lessons'], ['Reading', '#/reading'], ['Listening exercises', '#/listen'], ['Speaking', '#/speak'], ['Case simulations', '#/psych/cases'], ['More', '#/more']]
    .forEach(([t, r]) => push('Page', t, '', '', r));
  App.searchAll = (q, limit) => {
    const nq = norm(q);
    if (nq.length < 1) return [];
    const words = nq.split(/\s+/).filter(Boolean);
    const out = [];
    App.searchDict(q).slice(0, limit ? 6 : 60).forEach((r) => out.push({ type: 'Dictionary', title: r.e.tl, sub: r.e.en + (r.why ? ' · ' + r.why : ''), route: '#/dict/' + r.e.id, s: r.s + 20 }));
    IDX.concat((window.HowTo ? HowTo.searchEntries() : []).map((e) => ({ type: 'Guide', title: e.title, sub: '', text: norm(e.title + ' ' + e.text), route: e.href }))).forEach((it) => {
      let s = 0;
      for (const w of words) { const ws = score(it.text, w); if (!ws) { s = 0; break; } s += ws; }
      if (norm(it.title).includes(nq)) s += 40;
      if (s) out.push(Object.assign({ s: s / words.length }, it));
    });
    out.sort((a, b) => b.s - a.s);
    return limit ? out.slice(0, limit) : out;
  };

  /* ---------- Cards and decks ---------- */
  App.cardFor = (id) => {
    if (id.startsWith('d')) { const e = App.dictById[id]; return e && { id, tl: e.tl, en: e.en, note: e.note, sub: POS[e.pos] || '' }; }
    if (id.startsWith('p:')) {
      const [, sid, i] = id.split(':');
      const s = (window.PSYCH_SECTIONS || []).find((x) => x.id === sid);
      const p = s && s.phrases[+i];
      if (!p) return null;
      return { id, tl: state.settings.register === 'c' ? p.c || p.f : p.f, en: p.en, note: p.n, sub: s.title, alt: state.settings.register === 'c' ? p.f : p.c };
    }
    if (id.startsWith('v:')) {
      const [, r, af, asp] = id.split(':');
      const v = (window.VERBS || []).find((x) => x.r === r);
      const f = v && App.verbForms(v)[af];
      if (!f) return null;
      return { id, tl: f[asp], en: v.en + ' — ' + Conj.ASPECTS[asp].toLowerCase(), sub: Conj.FOCUS[af] || '' };
    }
    if (id.startsWith('af:')) {
      const w = id.slice(3);
      const it = (window.AFFIX_ITEMS || []).find((x) => x.w.toLowerCase() === w.toLowerCase());
      if (!it) return null;
      const t = (window.AFFIX_TYPES || []).find((x) => x.id === it.t);
      return { id, tl: it.w, en: it.en, note: 'root ' + it.r + (it.note ? '. ' + it.note : ''), sub: (t ? t.tl : it.t) + ' · panlapi' };
    }
    if (id.startsWith('vs:')) {
      const [, r, i] = id.split(':');
      const s = ((window.VERB_SENTENCES || {})[r] || [])[+i];
      if (!s) return null;
      return { id, tl: s[0], en: s[1], note: s[5] || '', sub: r + ' · ' + (Conj.ASPECTS[s[3]] || 'bare root').toLowerCase() };
    }
    return null;
  };
  App.verbForms = (v) => {
    const out = {};
    v.a.forEach((af) => { const c = Conj.conjugate(v.r, af); out[af] = c; });
    Object.entries(v.o || {}).forEach(([af, arr]) => { out[af] = { inf: arr[0], com: arr[1], inc: arr[2], con: arr[3] }; });
    return out;
  };

  App.decks = () => {
    const decks = [];
    const catGroups = {};
    DICT.forEach((e) => { (catGroups[e.cat] = catGroups[e.cat] || []).push(e.id); });
    const psychAll = [];
    (window.PSYCH_SECTIONS || []).forEach((s) => s.phrases.forEach((p, i) => psychAll.push('p:' + s.id + ':' + i)));
    decks.push({ id: 'due', name: 'All due reviews', group: 'Review', ids: Object.keys(state.srs).filter((k) => state.srs[k].due <= Date.now()) });
    decks.push({ id: 'mistakes', name: 'My mistakes', group: 'Review', ids: state.mistakes.slice() });
    decks.push({ id: 'psych', name: 'Psychiatry phrases (all)', group: 'Psychiatry', ids: psychAll });
    (window.PSYCH_SECTIONS || []).forEach((s) => decks.push({ id: 'ps-' + s.id, name: s.title, group: 'Psychiatry', ids: s.phrases.map((p, i) => 'p:' + s.id + ':' + i) }));
    const clinicalCats = ['health', 'mind', 'risk', 'substance', 'clinical', 'stigma', 'beliefs', 'emotions'];
    Object.keys(App.CATS).forEach((c) => { if (catGroups[c]) decks.push({ id: 'c-' + c, name: App.CATS[c], group: clinicalCats.includes(c) ? 'Clinical vocabulary' : 'Vocabulary', ids: catGroups[c] }); });
    const vids = [];
    (window.VERBS || []).forEach((v) => { const f = App.verbForms(v); Object.keys(f).forEach((af) => ['com', 'inc', 'con'].forEach((asp) => vids.push('v:' + v.r + ':' + af + ':' + asp))); });
    decks.push({ id: 'verbs', name: 'Verb forms', group: 'Vocabulary', ids: vids });
    const sAll = [], sClin = [];
    (window.VERBS || []).forEach((v) => (((window.VERB_SENTENCES || {})[v.r]) || []).forEach((s, i) => { const id = 'vs:' + v.r + ':' + i; sAll.push(id); if (/c/.test(s[4] || '')) sClin.push(id); }));
    if (sAll.length) decks.push({ id: 'verb-sent', name: 'Verb sentences (all)', group: 'Vocabulary', ids: sAll });
    if (sClin.length) decks.push({ id: 'verb-sent-clin', name: 'Verb sentences: clinical', group: 'Clinical vocabulary', ids: sClin });
    return decks;
  };

  /* ---------- Spaced repetition (SM-2 variant) ---------- */
  App.srsQueue = (ids) => {
    const now = Date.now();
    const due = ids.filter((id) => state.srs[id] && state.srs[id].due <= now);
    if (state.newToday.date !== today()) state.newToday = { date: today(), n: 0 };
    const allowance = Math.max(0, state.settings.newPerDay - state.newToday.n);
    const fresh = ids.filter((id) => !state.srs[id]).slice(0, Math.min(allowance, 20));
    return shuffle(due).concat(fresh);
  };
  App.srsGrade = (id, g) => { // g: 0 again, 1 hard, 2 good, 3 easy
    const isNew = !state.srs[id];
    const c = state.srs[id] || { e: 2.5, i: 0, r: 0, due: 0 };
    if (isNew) state.newToday.n++;
    if (g === 0) { c.r = 0; c.i = 0; c.e = Math.max(1.3, c.e - 0.2); c.due = Date.now() + 60 * 1000; }
    else {
      c.r++;
      if (c.r === 1) c.i = g === 3 ? 3 : 1;
      else if (c.r === 2) c.i = g === 1 ? 3 : 6;
      else c.i = Math.round(c.i * (g === 1 ? 1.2 : g === 3 ? c.e * 1.3 : c.e));
      c.e = Math.max(1.3, c.e + (g === 1 ? -0.15 : g === 3 ? 0.15 : 0));
      c.due = Date.now() + c.i * 864e5;
    }
    state.srs[id] = c;
    state.stats.reviews++;
    App.recordAnswer(g > 0, id);
  };
  App.nextLabel = (id, g) => {
    const c = state.srs[id] || { e: 2.5, i: 0, r: 0 };
    if (g === 0) return '1 min';
    let i;
    if (c.r === 0) i = g === 3 ? 3 : 1; else if (c.r === 1) i = g === 1 ? 3 : 6; else i = Math.round(c.i * (g === 1 ? 1.2 : g === 3 ? c.e * 1.3 : c.e));
    return i < 30 ? i + 'd' : i < 365 ? Math.round(i / 30) + 'mo' : (i / 365).toFixed(1) + 'y';
  };

  /* ---------- Speech ----------
     1. Recorded audio pack (audio/manifest.json + audio/<key>.mp3), natural Filipino voice.
     2. Device Filipino voice, if installed.
     3. A device voice whose language reads Tagalog spelling closely (Indonesian, Malay, Spanish), never English. */
  const synth = window.speechSynthesis;
  App.voices = () => (synth ? synth.getVoices() : []);
  const L = window.LANG;
  App.filipinoVoices = () => App.voices().filter((v) => L.voiceLang.test(v.lang) || L.voiceNameMatch.test(v.name));
  App.nativeVoices = App.filipinoVoices;
  const NEAR = L.nearVoices;
  App.bestTagalogVoice = () => {
    const all = App.voices();
    const chosen = all.find((x) => x.name === state.settings.voice);
    if (chosen) return { voice: chosen, kind: 'chosen' };
    const fil = App.filipinoVoices();
    if (fil.length) return { voice: fil.find((v) => /natural|neural|online|google/i.test(v.name)) || fil[0], kind: 'filipino' };
    for (const re of NEAR) { const v = all.filter((x) => re.test(x.lang)); if (v.length) return { voice: v.find((x) => x.localService) || v[0], kind: 'near' }; }
    return { voice: null, kind: 'none' };
  };
  App.canSpeak = !!synth;
  App.pack = { keys: new Set(), info: null, ready: false };
  App.loadAudioPack = () => fetch('audio/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
    if (m && Array.isArray(m.keys) && m.keys.length) { App.pack.keys = new Set(m.keys); App.pack.info = m; }
  }).catch(() => {}).finally(() => { App.pack.ready = true; });
  // Stage directions are not spoken: a "(...)" at the start of a line or next to an ellipsis, as in
  // "(tumango) ...Hindi po." Parentheses inside a sentence ("nganga (bunga, mama, buyo)") stay.
  // tools/collect-texts.js applies the same rule, so audio keys match.
  App.spoken = (t) => (window.PRONOUNCE || String)(String(t || '').replace(/^\s*\([^)]*\)\s*/, '').replace(/(\.\.\.|…)\s*\([^)]*\)/g, '$1').replace(/\([^)]*\)\s*(?=\.\.\.|…)/g, '')).replace(/\s+/g, ' ').trim(); // PRONOUNCE: js/pronounce.js (Doc → Dok, NCMH → en-si-em-eyts)
  App.hasClip = (text) => state.settings.voiceSource !== 'device' && App.pack.keys.has(AudioKey(App.spoken(text)));
  let current = null; // { audio } or { utter }
  const haltCurrent = () => {
    if (current && current.audio) { try { current.audio.pause(); } catch (e) {} }
    if (current && current.done) current.done();
    current = null;
    if (synth) synth.cancel();
  };
  App.stopSpeech = () => { App._seq = (App._seq || 0) + 1; haltCurrent(); };
  // Speak Tagalog text; resolves when finished. opts.lang = 'en' speaks English with the device voice.
  App.speakAsync = (text, opts) => new Promise((resolve) => {
    opts = opts || {};
    haltCurrent();
    text = App.spoken(text);
    if (!text) return resolve();
    const rate = opts.rate || state.settings.rate || 0.85;
    let finished = false;
    const done = () => { if (!finished) { finished = true; resolve(); } };
    if (opts.lang !== 'en' && App.hasClip(text)) {
      const a = new Audio('audio/' + AudioKey(text) + '.mp3');
      a.playbackRate = Math.min(1.4, Math.max(0.6, rate / 0.85));
      a.preservesPitch = true;
      current = { audio: a, done };
      a.onended = done; a.onerror = () => { App.pack.keys.delete(AudioKey(text)); done(); };
      a.play().catch(done);
      return;
    }
    if (!synth) { if (!opts.quiet) App.toast('Audio is not available in this browser.'); return setTimeout(done, 800); }
    const u = new SpeechSynthesisUtterance(text);
    if (opts.lang === 'en') u.lang = 'en-US';
    else { const b = App.bestTagalogVoice(); if (b.voice) { u.voice = b.voice; u.lang = b.voice.lang; } else u.lang = L.bcp47; }
    u.rate = rate;
    u.onend = done; u.onerror = done;
    current = { utter: u, done };
    setTimeout(done, 15000 + text.length * 120);
    synth.speak(u);
  });
  App.speak = (text, opts) => { App._seq = (App._seq || 0) + 1; App.speakAsync(text, opts); };
  App.speakAll = async (texts, gapMs) => { const tok = (App._seq = (App._seq || 0) + 1); for (const t of texts) { if (App._seq !== tok) return; await App.speakAsync(t); if (gapMs) await new Promise((r) => setTimeout(r, gapMs)); } };
  // Describes what the learner will hear, for notices and settings.
  App.audioStatus = () => {
    const pack = App.pack.info && state.settings.voiceSource !== 'device';
    const b = App.bestTagalogVoice();
    return { pack: !!pack, packCount: App.pack.keys.size, voiceKind: b.kind, voiceName: b.voice ? b.voice.name + ' (' + b.voice.lang + ')' : '' };
  };
  if (synth) synth.onvoiceschanged = () => { App.voicesReady = true; };

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  App.canListen = !!SR;
  App.listen = (onResult, onEnd) => {
    if (!SR) return null;
    const r = new SR();
    r.lang = L.bcp47; r.interimResults = false; r.maxAlternatives = 3;
    r.onresult = (ev) => { const alts = [...ev.results[0]].map((a) => a.transcript); onResult(alts); };
    r.onerror = (ev) => { App.toast(ev.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Speech recognition stopped: ' + ev.error); };
    r.onend = () => onEnd && onEnd();
    try { r.start(); } catch (e) { return null; }
    return r;
  };
  // Word-level similarity 0–100
  App.similarity = (a, b) => {
    const A = norm(a).replace(/[^a-z0-9\s-]/g, '').split(/[\s-]+/).filter(Boolean);
    const B = norm(b).replace(/[^a-z0-9\s-]/g, '').split(/[\s-]+/).filter(Boolean);
    if (!A.length) return 0;
    const dp = Array.from({ length: A.length + 1 }, (_, i) => [i].concat(Array(B.length).fill(0)));
    for (let j = 1; j <= B.length; j++) dp[0][j] = j;
    for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    return Math.max(0, Math.round(100 * (1 - dp[A.length][B.length] / Math.max(A.length, B.length))));
  };

  // Record and compare (MediaRecorder)
  App.canRecord = !!(navigator.mediaDevices && window.MediaRecorder);
  App.record = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))); }));
    rec.start();
    return { stop: () => { rec.stop(); return done; } };
  };

  /* ---------- Toast ---------- */
  // 3.10.0: print the current page through the browser on a given paper size ('A4' | 'LETTER' | 'A5') and margin ("Save as
  // PDF" in the print window makes the PDF). Used by the picture sheets and the body map (js/picture-print.js); the other
  // handouts are built with pdfmake (js/handout.js).
  App.printWith = (size, margin) => {
    let st = document.getElementById('pagecss');
    if (!st) { st = document.createElement('style'); st.id = 'pagecss'; document.head.appendChild(st); }
    st.textContent = '@media print { @page { size: ' + (size === 'LETTER' ? 'letter' : size || 'A4') + '; margin: ' + (margin || '14mm') + '; } }';
    window.print();
  };

  /* ---------- Saving a PDF (3.25.1) ---------- */
  // On an iPhone or iPad a downloaded PDF opens over the app, and an app opened from the Home Screen has no Back button
  // there, so the reader is stuck. On those devices the finished PDF is offered in a panel whose button opens the share
  // sheet (Save to Files, Print, AirDrop, Messages). The share sheet needs a fresh tap, which is why it does not open by
  // itself after the PDF is made. Every other device downloads the file as before.
  App.isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  App.isStandalone = () => !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
  const downloadBlob = (blob, name) => {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 40000);
  };
  // App.savePdf(blob, name, status): status(text) is called with each message for the page that made the PDF.
  App.savePdf = (blob, name, status) => {
    const say = status || (() => {});
    if (!App.isIOS()) { downloadBlob(blob, name); say('Downloaded ' + name); return; }
    let file = null; try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
    const canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
    const canLink = !canShare && !App.isStandalone();   // a Safari tab can download; the Home Screen app cannot
    document.querySelectorAll('.pdfsave').forEach((x) => x.remove());
    const d = document.createElement('dialog');
    d.className = 'pdfsave'; d.setAttribute('aria-labelledby', 'pdfsaveT');
    d.innerHTML = '<h2 id="pdfsaveT">Your PDF is ready</h2><p class="pdfsave__n">' + App.esc(name) + '</p>' +
      '<p>' + (canShare ? 'Tap Save or share, then choose <b>Save to Files</b> to keep it on this device. You can also print it or send it from there.'
        : canLink ? 'Tap Download. Safari keeps the file in Downloads, in the Files app.'
          : 'This version of iOS cannot save a PDF from the Home Screen app. Open Usap Tayo in Safari and make the PDF there, or update iOS.') + '</p>' +
      '<p class="small pdfsave__e" role="status"></p>' +
      '<div class="pdfsave__b">' + (canShare || canLink ? '<button type="button" class="btn primary" data-save>' + (canShare ? 'Save or share' : 'Download') + '</button>' : '') +
      '<button type="button" class="btn" data-close>Back to the app</button></div>';
    document.body.appendChild(d);
    const close = () => { window.removeEventListener('hashchange', close); if (d.open && d.close) d.close(); d.remove(); };
    window.addEventListener('hashchange', close);
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    d.onclick = (e) => { if (e.target === d) close(); };
    d.querySelector('[data-close]').onclick = close;
    const go = d.querySelector('[data-save]');
    if (go) go.onclick = () => {
      if (!canShare) { downloadBlob(blob, name); say('Downloaded ' + name); close(); return; }
      navigator.share({ files: [file] }).then(() => { say('Done: ' + name); close(); }).catch((err) => {
        // Closing the share sheet without choosing is not an error: the panel stays so it can be opened again.
        if (!err || err.name !== 'AbortError') d.querySelector('.pdfsave__e').textContent = 'The share sheet did not open. Tap Save or share again.';
      });
    };
    say('PDF ready');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  };
  let toastTimer;
  App.toast = (msg) => {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600);
  };

  /* ---------- Icons ---------- */
  const I = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  App.icons = {
    home: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
    book: I('<path d="M4 4h10a4 4 0 014 4v12H8a4 4 0 01-4-4z"/><path d="M4 16a4 4 0 014-4h10"/>'),
    cards: I('<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 012 2v12"/>'),
    verb: I('<path d="M4 7h16M4 12h10M4 17h6"/><path d="M17 14l3 3-3 3"/>'),
    star: I('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>'),
    starOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/></svg>',
    affix: I('<rect x="3" y="8" width="5" height="8" rx="1.5"/><rect x="9.5" y="8" width="5" height="8" rx="1.5"/><rect x="16" y="8" width="5" height="8" rx="1.5"/>'),
    lesson: I('<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c3 2 9 2 12 0v-5"/>'),
    read: I('<path d="M2 5h7a3 3 0 013 3v12a2 2 0 00-2-2H2z"/><path d="M22 5h-7a3 3 0 00-3 3v12a2 2 0 012-2h8z"/>'),
    speak: I('<path d="M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z"/>'),
    brain: I('<path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 003 3h1V4z"/><path d="M15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-3 3h-1V4z"/>'),
    chart: I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    spark: I('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'),
    info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    target: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
    sound: I('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/>'),
    mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'),
    rec: I('<circle cx="12" cy="12" r="7"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    check: I('<path d="M5 12l5 5L20 7"/>'),
    sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: I('<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>'),
    eye: I('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
    case: I('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2"/><path d="M12 11v5M9.5 13.5h5"/>'),
    ear: I('<path d="M6 9a6 6 0 1112 0c0 3-2 4-3 5.5S14 18 12 19.5 8 20 8 18"/><path d="M10 9a2 2 0 114 0c0 1.5-1.5 2-1.5 3"/>'),
    search: I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
    picture: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/>'),
    sign: I('<path d="M12 3v18"/><path d="M5 6h11l3 3-3 3H5z"/>')
  };
  App.sayBtn = (text, label) => '<button class="say" data-say="' + esc(text) + '" title="Listen" aria-label="Listen' + (label ? ': ' + esc(label) : '') + '">' + App.icons.sound + '</button>';
})();
