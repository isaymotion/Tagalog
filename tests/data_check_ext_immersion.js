/* 3.25.0: Immersion page data (immersion/sources.js, window.IMMERSION). Ids are permanent because stars are saved under them. */
module.exports = (C, bad, counts, repo) => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const f = path.join(repo, 'immersion', 'sources.js');
  if (!fs.existsSync(f)) return bad('immersion/sources.js missing');
  if (!fs.readFileSync(path.join(repo, 'index.html'), 'utf8').includes('src="immersion/sources.js"')) bad('immersion/sources.js is not in index.html');
  if (!C.IMMERSION) vm.runInContext(fs.readFileSync(f, 'utf8'), C, { filename: 'immersion/sources.js' });   // data_check only loads js/, data/ and pictures/
  const I = C.IMMERSION;
  if (!I || typeof I !== 'object') return bad('IMMERSION missing');
  const arr = (k) => { if (I[k] == null) return []; if (!Array.isArray(I[k])) { bad('immersion ' + k + ' is not a list'); return []; } return I[k]; };
  const str = (s) => typeof s === 'string' && s.trim() !== '', https = (u) => typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u);
  const levels = arr('levels'), sources = arr('sources'), groups = arr('groups'), captions = arr('captions');
  const speaks = I.speaks || {}, KINDS = ['youtube', 'video', 'podcast', 'radio', 'news', 'reader', 'site', 'facebook'], CC = ['', 'en', 'fil', 'auto', 'none'];
  if (!levels.length) bad('immersion levels missing');
  if (I.checked && !/^\d{4}-(0[1-9]|1[0-2])$/.test(I.checked)) bad('immersion checked must be YYYY-MM: ' + I.checked);
  arr('ccLangs').forEach((c) => { if (!Array.isArray(c) || !/^[a-z]{2,3}$/.test(c[0]) || !str(c[1])) bad('immersion ccLangs entry ' + JSON.stringify(c)); });
  if (I.lookup && (!str(I.lookup.label) || !https(I.lookup.url))) bad('immersion lookup needs a label and an https url');
  const gids = new Set();
  groups.forEach((g) => {
    if (!str(g.id) || !str(g.title)) bad('immersion group without id or title ' + JSON.stringify(g));
    if (gids.has(g.id)) bad('immersion duplicate group ' + g.id); gids.add(g.id);
    if (!['watch', 'listen', 'read'].includes(g.tab)) bad('immersion group ' + g.id + ' has an unknown tab ' + g.tab);
  });
  const ids = new Set(), used = new Set();
  sources.forEach((x) => {
    const w = 'immersion ' + (x.id || JSON.stringify(x).slice(0, 60));
    if (!/^im-\d{3}$/.test(x.id || '')) bad(w + ': id must be im-NNN');
    if (ids.has(x.id)) bad(w + ': duplicate id'); ids.add(x.id);
    if (!str(x.title)) bad(w + ': no title');
    if (!https(x.url)) bad(w + ': url is not https: ' + x.url);
    if (!gids.has(x.g)) bad(w + ': unknown group ' + x.g); used.add(x.g);
    if (!KINDS.includes(x.kind)) bad(w + ': unknown kind ' + x.kind);
    if (x.lv != null) {
      if (!Array.isArray(x.lv) || !x.lv.length || x.lv.length > 2 || x.lv.some((l) => !levels.includes(l))) bad(w + ': levels ' + JSON.stringify(x.lv));
      else if (x.lv[1] && levels.indexOf(x.lv[1]) < levels.indexOf(x.lv[0])) bad(w + ': level range is reversed');
    }
    if (x.speaks && !Object.prototype.hasOwnProperty.call(speaks, x.speaks)) bad(w + ': unknown speaks ' + x.speaks);
    if (x.cc && !CC.includes(x.cc)) bad(w + ': unknown cc ' + x.cc);
    if (x.yt) {
      if (x.kind !== 'youtube') bad(w + ': yt on a source that is not kind youtube');
      if (!x.yt.v && !x.yt.list) bad(w + ': yt needs v or list');
      if (x.yt.v && !/^[\w-]{11}$/.test(x.yt.v)) bad(w + ': yt.v ' + x.yt.v);
      if (x.yt.list && !/^(PL|UU|OL|FL)[\w-]{10,60}$/.test(x.yt.list)) bad(w + ': yt.list ' + x.yt.list);
    }
  });
  gids.forEach((g) => { if (!used.has(g)) console.log('INFO immersion group without sources: ' + g); });
  captions.forEach((c, i) => {
    if (!str(c.title) || !Array.isArray(c.steps) || !c.steps.length || c.steps.some((s) => !str(s))) bad('immersion caption card ' + i + ' needs a title and steps');
    if (c.link && !https(c.link.url)) bad('immersion caption card ' + i + ' link is not https');
  });
  arr('tips').forEach((t) => { if (!levels.includes(t.lv) || !str(t.text)) bad('immersion tip ' + JSON.stringify(t)); });
  const g = I.guide || {}, con = g.contrast || [], head = g.contrastHead, listen = g.listen || [];
  if (head && (!Array.isArray(head) || head.length < 2 || head.length > 4 || head.some((h) => !str(h)))) bad('immersion guide.contrastHead needs 2 to 4 headings');
  con.forEach((r, i) => { if (!Array.isArray(r) || r.length < 2 || r.length > 4 || !str(r[0])) bad('immersion guide.contrast row ' + i); else if (head && r.length > head.length) bad('immersion guide.contrast row ' + i + ' has more cells than headings'); });
  listen.forEach((l, i) => { if (!str(l.title) || !Array.isArray(l.words) || !l.words.length || l.words.some((w) => !str(w))) bad('immersion guide.listen list ' + i + ' needs a title and words'); });
  const heads = new Set(C.App.DICT.map((e) => C.App.flat(e.tl)));
  const miss = (l) => [...new Set(l)].filter((w) => !heads.has(C.App.flat(w)));
  const m1 = miss(con.filter((r) => Array.isArray(r) && str(r[0])).map((r) => r[0])), m2 = miss([].concat(...listen.map((l) => l.words || [])).filter(str));
  if (m1.length) console.log('INFO immersion contrast words not in the dictionary (' + m1.length + '): ' + m1.join(', '));
  if (m2.length) console.log('INFO immersion listen words not in the dictionary (' + m2.length + '): ' + m2.join(', '));
  counts.immSources = sources.length; counts.immGroups = groups.length; counts.immCaptions = captions.length;
};
