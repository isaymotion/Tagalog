/* Immersion sources: PLACEHOLDER DATA, to be replaced with the real list in the same shape.
   Source ids (im-NNN) are permanent: stars are saved under them, so append only. Outside js/data on purpose: nothing here is
   recorded, and a change here must not start the audio job.
   source: { id, g (group id), kind (youtube | video | podcast | radio | news | reader | site | facebook), title, native?, url (https),
     lv: [from, to?], speaks?, cc? (en | fil | auto | none), geo?, cost? ('free' | 'free+paid'), clin?, en?, tip?, yt?: { v } or { list } }
   guide: { intro?, contrastTitle?, contrastNote?, contrastHead?: [2 to 4 headings], contrast: [[headword, …up to 3 more cells]],
     listenTitle?, listenNote?, listen: [{ title, note?, words: [dictionary headwords] }] } */
window.IMMERSION = {
  checked: '2026-12',
  lang: 'tl',
  levels: ['A1', 'A2', 'B1', 'B2', 'Native'],
  ccLangs: [['fil', 'Filipino'], ['en', 'English']],
  speaks: { tl: 'Tagalog', 'tl+en': 'Tagalog, explained in English', taglish: 'Taglish', en: 'English' },
  lookup: { label: 'Tagalog.com', url: 'https://www.tagalog.com/dictionary/#' },
  intro: 'Placeholder: a sentence or two about real Tagalog online.',
  summary: 'Placeholder: what captions and translation tools can do for Tagalog.',
  groups: [
    { id: 'w-learn', tab: 'watch', title: 'Lessons on video', note: 'Placeholder group.' },
    { id: 'l-pod', tab: 'listen', title: 'Podcasts', note: 'Placeholder group.' },
    { id: 'r-news', tab: 'read', title: 'News', note: 'Placeholder group.' }
  ],
  sources: [
    { id: 'im-001', g: 'w-learn', kind: 'youtube', title: 'Placeholder video', native: 'Halimbawang video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', lv: ['A1', 'A2'], speaks: 'tl+en', cc: 'en', cost: 'free', en: 'Placeholder description of a video.', tip: 'Placeholder tip.', yt: { v: 'dQw4w9WgXcQ' } },
    { id: 'im-002', g: 'l-pod', kind: 'podcast', title: 'Placeholder podcast', url: 'https://example.com/podcast', lv: ['B1', 'B2'], speaks: 'taglish', cost: 'free+paid', en: 'Placeholder description of a podcast.' },
    { id: 'im-003', g: 'r-news', kind: 'news', title: 'Placeholder news site', url: 'https://example.com/news', lv: ['Native'], speaks: 'tl', en: 'Placeholder description of a news site.' }
  ],
  captions: [
    { device: 'Phone and computer', title: 'Turn on captions in YouTube', steps: ['Play the video.', 'Tap CC on the player.', 'To change the language, open the gear, then Subtitles.'], note: 'Not every video has captions.' }
  ],
  tips: [{ lv: 'A1', text: 'Placeholder tip for this level.' }],
  guide: {
    intro: 'Placeholder: how careful speech changes at natural speed.',
    contrastTitle: 'Written and spoken',
    contrastHead: ['Written', 'What you hear', 'English'],
    contrast: [['hindi', "'di", 'no, not'], ['mayroon', "meron", 'there is, have']],
    listenTitle: 'Listen for these words',
    listenNote: 'Tick a word when you hear it in real speech.',
    listen: [{ title: 'Small words', words: ['kasi', 'naman', 'pala', 'talaga'] }]
  }
};
