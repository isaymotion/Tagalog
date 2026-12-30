/* How to Use: this app's own guide topics and tour steps. Shared topics (menu, Aa, backup, offline, install, updates) come from js/tour.js.
   Format and writing rules: app-howto-tour skill. Test after any change: python scripts/check_howto.py <app>. */
window.HOWTO = {
  prefix: 'usaptayo.',
  /* Opening a phrase section ticks it as done. A tour must not earn that tick, so put the list back afterwards. */
  before: function () { return JSON.stringify(App.state.done.sections || {}); },
  after: function (s) { App.state.done.sections = JSON.parse(s); App.save(); },
  quick: ['around', 'interview', 'learn', 'cards', 'display', 'backup'],
  topics: [
    {
      id: 'interview', title: 'Find the words for an interview', summary: 'Phrases by topic, with sound',
      body: [
        { steps: ['Tap **Psychiatry**.', 'Choose **Resident** or **Nurse** to see the phrases for your work.', 'Open a topic, such as mood, hallucinations or suicide risk.', 'Tap the **speaker** to hear a phrase.'] },
        'Phrases are shown in a respectful form (with **po**) and an everyday form. You can choose which one comes first in **Settings**.',
        'To practise from memory, tap **Recall**. It hides the Tagalog until you tap.',
        { note: 'These are practice phrasings for training, not validated translations. Confirm the wording with your supervisors and adapt it to each patient.' }
      ],
      tour: [
        { quick: true, at: '#/psych', target: 'main a[href="#/psych/s/opening"]', title: 'Pick an interview topic', text: 'Phrases are grouped the way you interview: opening, mood, psychosis, risk, MSE and more.' },
        { at: '#/psych', target: '[data-role="nurse"]', title: 'Resident or nurse', text: 'Switch this to see the phrases for your work.' },
        { quick: true, at: '#/psych/s/opening', target: '#ph0 [data-say]', title: 'Hear it', text: 'Every phrase has a speaker button. Turn your sound on.', act: 'Tap the speaker.', try: true, pause: 900 },
        { quick: true, at: '#/psych/s/opening', target: '#ph0 [data-addcard]', title: 'Save it for later', text: 'The plus button adds a phrase to your flashcards.' },
        { at: '#/psych/s/opening', target: '[data-m="recall"]', title: 'Test yourself', text: 'Recall hides the Tagalog. Say it aloud from the English, then tap to check.' }
      ]
    },
    {
      id: 'tools', title: 'Use it on the ward', summary: 'Point board, checklists and handouts',
      body: [
        'Tap **Psychiatry**, then **Ward tools**. You will find the point board, de-escalation, withdrawal and agitation, substance use, discharge and MSE tools.',
        'The **Print** tab makes handouts you can bring to the bedside.',
        { note: 'Do not type anything that identifies a patient.' }
      ],
      tour: [
        { at: '#/psych?tab=tools', target: 'main a[href="#/psych/point"]', title: 'Point board', text: 'Hand over the screen so a patient can point to an answer.' },
        { at: '#/psych?tab=print', target: 'main a[href="#/psych/handout"]', title: 'Printable handout', text: 'Make a paper copy of the phrases you need.' }
      ]
    },
    {
      id: 'learn', title: 'Learn Tagalog step by step', summary: 'Lessons, dictionary and drills',
      body: [
        'Home shows your **next lesson**. Each one is short and ends with a quiz. If you already know some Tagalog, take the **placement test** first.',
        '**Practice** has short drills you can finish in a few minutes. **Daily mix** gives you ten mixed questions.',
        'The **Dictionary** works both ways, from Tagalog or from English.'
      ],
      tour: [
        { quick: true, home: true, target: 'main .resume', title: 'Your next lesson', text: 'Lessons are short and go in order. Home always shows the next one.' },
        { at: '#/practice', target: 'main a[href="#/daily"]', title: 'Five spare minutes?', text: 'Daily mix gives you ten questions from different drills.' },
        { at: '#/dict', target: 'main input', title: 'Look up a word', text: 'Type in Tagalog or English.' }
      ]
    },
    {
      id: 'immersion', title: 'Practise with real Tagalog', summary: 'Videos, audio and reading by level',
      body: [
        { steps: ['Tap **Practice**, then **Immersion**. It is also in the menu, under Learn.', 'Choose **Watch**, **Listen** or **Read**, then your level.', 'Tap the **star** on a source you like. It collects under **Mine**.', 'After you listen, add your minutes to the **Listening log**. They count toward your streak.'] },
        'Heard a word you do not know? Type it in **Look up a word you hear**.',
        { note: 'The links open other sites and need internet. A video loads from YouTube only when you tap **Play here** or open the link.' }
      ],
      tour: [
        { at: '#/practice', target: 'main a[href="#/immersion"]', title: 'Open Immersion', text: 'You will find it on the Practice page, and in the menu under Learn.' },
        { at: '#/immersion', target: ['main .imm-filters .seg', 'main .imm-tabs'], title: 'Pick your level', text: 'The list then shows only what suits that level.' },
        { at: '#/immersion', target: 'main [data-star]', title: 'Star a source', text: 'Starred sources collect under Mine, so they are easy to find again.' },
        { at: '#/immersion', target: 'main .imm-logbtns', title: 'Log your minutes', text: 'Tap how long you listened. If you tap the wrong one, use Undo.' },
        { at: '#/immersion', target: ['#immq', 'main .imm-look'], title: 'Look up a word', text: 'Type a word the way it sounds to find it in the dictionary.' }
      ]
    },
    {
      id: 'cards', title: 'Remember it with flashcards', summary: 'Cards come back when you need them',
      body: [
        'Tap **Cards** and choose a deck. Cards you know come back less often, and cards you miss come back sooner.',
        '**All due reviews** gathers what is ready today, including phrases you added with the plus button. Wrong answers anywhere in the app go to **My mistakes**.'
      ],
      tour: [
        { quick: true, at: '#/flash', target: 'main a[href="#/flash/psych"]', title: 'Practise with cards', text: 'There is a deck for each interview topic. Cards you miss come back sooner.' }
      ]
    },
    {
      id: 'pins', title: 'Keep favourites on Home', summary: 'Pin the pages you use most',
      body: ['Tap the **star** beside a page’s title to pin it to Home. Tap it again to remove it.'],
      tour: [{ at: '#/psych', target: 'main .pin', title: 'Pin this page', text: 'The star puts a shortcut to this page on Home.' }]
    }
  ]
};
