const fs=require('fs');
const W=JSON.parse(fs.readFileSync('research-watch-listen.json','utf8')).sources;
const R=JSON.parse(fs.readFileSync('research-read.json','utf8')).sources;
const G=JSON.parse(fs.readFileSync('guide.json','utf8'));
G.guide.contrast=G.guide.contrast.filter(r=>r[0]!=='kaniya');
const drop=new Set(['DepEd TV Channel - Kindergarten','Wake Up With Jim and Saab','Teka Teka',"Judy Ann's Kitchen",'Comprehensible Tagalog Podcast (YouTube)','Si Lila at ang iba\'t ibang Kultura ng Pag-asa (DepEd)','VeritasPH daily readings (Radyo Veritas 846)']);
const groups=[
 ['w-learn','watch','Lessons explained in English','Teachers who explain Tagalog in English. A good start while your ear is still new.'],
 ['w-easy','watch','Easy Tagalog for learners','Slow, clear Tagalog made to be understood from pictures and context, and school lessons for children.'],
 ['w-news','watch','News','Official news channels. Short clips at natural speed. Reports in Filipino use many English words.'],
 ['w-life','watch','Everyday Philippines','Documentaries and science made for Filipino viewers. Pictures carry much of the meaning.'],
 ['w-health','watch','Health and mental health','Channels of the health department and mental health groups. For listening practice, not for clinical guidance.'],
 ['l-learner','listen','Podcasts for learners','Tagalog shaped for learners. Replay short stretches and say them aloud.'],
 ['l-native','listen','Podcasts for Filipino listeners','Made for Filipinos, at full speed, often in Taglish. Start with a topic you already know.'],
 ['l-radio','listen','Radio','News and talk radio from Manila. Call-in programmes are close to how patients speak.'],
 ['l-faith','listen','Faith listening','Optional. Readings said aloud in formal Tagalog.'],
 ['r-learn','read','Free courses and lessons','Lessons and course packets you can read at your own pace.'],
 ['r-ref','read','Dictionaries and reference','For checking a word, its stress and its root.'],
 ['r-kids','read','Children\'s books and readers','Short books with pictures. The fastest way to start reading whole texts.'],
 ['r-news','read','News in Filipino','Newspapers and news sites written in Filipino. Tabloids use the everyday words patients use.'],
 ['r-health','read','Health and mental health for patients','Patient pages in Filipino from health agencies. Several are from Australia or the United States, so the services they name are not in the Philippines. Check the current page before you hand one to a patient.'],
 ['r-faith','read','Faith reading','Optional. Scripture in Tagalog on the publishers\' own pages. A passage you already know in English makes the Tagalog easier.'],
];
const order=groups.map(g=>g[0]);
const all=[...W,...R].filter(s=>!drop.has(s.title)).sort((a,b)=>order.indexOf(a.g)-order.indexOf(b.g));
const fix=s=>{ // editorial fixes
 if(s.title.startsWith('Washington State DOH')) s.tip='Read it for crisis words only. This line does not serve the Philippines.';
 if(s.title==='Radyo Veritas 846') s.speaks='taglish';
 return s;};
let n=0;
const sources=all.map(fix).map(s=>{const o={id:'im-'+String(++n).padStart(3,'0'),g:s.g,kind:s.kind,title:s.title};
 if(s.native&&s.native!==s.title)o.native=s.native; o.url=s.url; o.lv=s.lv[0]===s.lv[1]?[s.lv[0]]:s.lv; o.speaks=s.speaks;
 if(s.cc)o.cc=s.cc; if(s.yt)o.yt=s.yt; if(s.cost==='free+paid')o.cost='free+paid'; if(s.clin||/health/.test(s.g))o.clin=true; o.en=s.en; o.tip=s.tip; return o;});
const captions=[
 {device:'YouTube app or youtube.com',title:'Filipino captions on YouTube',steps:['Play the video.','Tap CC on the player.','If the captions are in another language, open Settings (the gear), then Captions, and choose Filipino.'],note:'YouTube makes automatic Filipino captions for many uploaded videos and Shorts, but not for live streams. Automatic captions make mistakes with names, drug terms and fast speech.',link:{label:'YouTube help: automatic captions',url:'https://support.google.com/youtube/answer/6373554?hl=en'}},
 {device:'YouTube app (Android, iPhone, iPad)',title:'Read the captions in English',steps:['Play a video that has captions.','Android: tap the video, then Settings, then Captions. iPhone and iPad: tap More, then Captions.','Tap Auto-translate and choose English.'],note:'This works only when the video already has captions. The translation is by machine, so use it to follow the gist.',link:{label:'YouTube help: captions',url:'https://support.google.com/youtube/answer/100078?hl=en'}},
 {device:'YouTube app or youtube.com',title:'Slow the video down',steps:['Open the player Settings.','Tap Speed (Playback speed).','Choose 0.75. Go back to Normal when you follow most of it.'],link:{label:'YouTube help: playback speed',url:'https://support.google.com/youtube/answer/7509567?hl=en'}},
 {device:'Any phone',title:'Google Translate app held near a speaker',steps:['Open Google Translate and set Tagalog to English.','Start live translate and hold the phone near the radio or speaker.','Read the English as a rough guide, then replay and listen again without it.'],note:'Google lists Tagalog for live translate. It needs internet.',link:{label:'Google Translate help',url:'https://support.google.com/translate/answer/6142474?hl=en'}},
 {device:'Any phone',title:'Microsoft Translator',steps:['Install Microsoft Translator.','Choose Filipino and English.','Use the microphone to translate what you hear.'],note:'Microsoft lists Filipino for speech and text.',link:{label:'Microsoft Translator languages',url:'https://www.microsoft.com/en-us/translator/languages/'}},
 {device:'iPhone, iPad, Android, Windows 11, Mac',title:'Built-in live captions: not for Filipino yet',steps:['Live Captions on iPhone, iPad and Mac, Live Caption on Android and live captions on Windows 11 do not list Filipino.','Use YouTube captions or a translate app instead.'],note:'Checked on the makers\' own pages in December 2026.',link:{label:'Android help: Live Caption',url:'https://support.google.com/accessibility/android/answer/9350862?hl=en'}},
];
const I={checked:'2026-12',lang:'tl',levels:['A1','A2','B1','B2','Native'],ccLangs:[['fil','Filipino'],['en','English']],
 speaks:{tl:'Tagalog','tl+en':'Tagalog, explained in English',taglish:'Taglish',en:'English'},
 lookup:{label:'Tagalog.com',url:'https://www.tagalog.com/dictionary/'},
 intro:'Outside sources for hearing and reading real Tagalog. They are not part of the app, so check new words before you use them with a patient. Levels are a rough guide.',
 summary:'YouTube can caption many Filipino videos and translate those captions to English. The live-caption tools built into phones and computers do not handle Filipino yet. Translate apps can follow spoken Tagalog roughly. Machine captions make mistakes, and these tools are not for use with patients: do not run a patient\'s speech through them.',
 groups:groups.map(([id,tab,title,note])=>({id,tab,title,note})),sources,captions,tips:G.tips,guide:G.guide};
const head='/* Immersion sources (3.25.0). Shape as in Aklanon, Hablemos and Hanashimasho immersion/sources.js. ids are permanent: append only.\n   Links were opened by a researcher on 30 Dec 2026; channels that could not be opened were confirmed from the owner\'s own site or a search listing.\n   Levels and language labels are estimates. The Ear guide is a Claude draft pending native review.\n   Outside js/data on purpose (nothing here is recorded). */\n';
fs.writeFileSync('sources.js',head+'window.IMMERSION = '+JSON.stringify(I,null,1)+';\n');
const c={};sources.forEach(s=>c[s.g]=(c[s.g]||0)+1);console.log(sources.length,JSON.stringify(c));
const bad=JSON.stringify(I).match(/—| – /g);console.log('dashes',bad);
