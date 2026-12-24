// The owner's view: who got where, and where they stopped. Hebrew only.
import he from '../locales/he.js';
import { fill } from './i18n.js';

const main = document.getElementById('main');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter((x) => x != null && x !== false)); return n; };
const options = Object.fromEntries(he.onboarding.map((q) => [q.id, Object.fromEntries((q.options || []).map(([id, label]) => [id, fill(label)]))]));
const STEPS = { pick: 'בחירת AI', setup: 'התקנת AI', send: 'ההודעה', sending: 'המתנה ל-AI', fixing: 'איך מבקשים תיקון', decide: 'ההחלטה', fix: 'בקשת תיקון', check: 'איך בודקים', quiz: 'שאלה', explain: 'הסבר', external: 'בחירת AI חיצוני', external_steps: 'ביצוע ב-AI חיצוני', external_paste: 'הדבקת התשובה', external_review: 'בדיקת התשובה', done: 'סיום' };
const SCREENS = { check: 'קיצור דרך', welcome: 'פתיחה', home: 'מסך ראשי', lessons: 'כל השיעורים', settings: 'הגדרות', signin: 'חיבור ממכשיר נוסף' };
const TOPICS = { navigation: 'איך מתקדמים', word_meaning: 'מילה לא ברורה', what_is_ai: 'מה זה AI', trust: 'אמון', writing: 'ניסוח', external_ai: 'AI חיצוני', technical: 'תקלה טכנית', privacy: 'פרטיות', other: 'אחר' };
const DECISIONS = { ok: 'מתאים לי', fix: 'לבקש תיקון', check: 'לבדוק קודם' };

function screenName(s = '') {
  const [a, id, step] = s.split('/');
  if (a === 'hello') return `היכרות: ${fill(he.onboarding.find((q) => q.id === id)?.title || id)}`;
  if (a === 'lesson') return `${fill(he.lessons[id]?.title || id)}: ${step?.startsWith('round') ? `סבב ${Number(step.slice(6)) + 1}` : STEPS[step] || step}`;
  if (a === 'check') return `קיצור דרך ${id}${step === 'result' ? ': תוצאה' : step ? `: שאלה ${Number(step.slice(2)) + 1}` : ''}`;
  return SCREENS[a] || s;
}
function eventText({ type, data: d }) {
  switch (type) {
    case 'start': return 'לחיצה על "מתחילים"';
    case 'back': return 'חזרה אחורה';
    case 'idle': return 'עצירה של דקה בלי פעולה';
    case 'help_open': return 'פתיחת "לא הבנתי משהו"';
    case 'help_result': return `עזרה בנושא ${TOPICS[d.topic] || d.topic}: ${{ yes: 'עזר', no: 'לא עזר', went: 'עבר למסך אחר' }[d.clear]}${d.source === 'fallback' ? ' (ה-AI לא היה זמין)' : ''}`;
    case 'ai': return `${d.fix ? 'תיקון' : 'תשובה'} מה-AI${d.source === 'fallback' ? ' (תשובה מוכנה)' : ''}`;
    case 'decision': return `החלטה: ${DECISIONS[d.choice] || d.choice}`;
    case 'quiz': return d.right ? 'תשובה נכונה' : 'תשובה שגויה';
    case 'external': return `AI חיצוני: ${{ chosen: 'בחירה', setup_chosen: 'בחר AI להתקנה', setup_opened: 'פתח את האתר', setup_done: 'הצליח להתקין', setup_stuck: 'נתקע בהתקנה', copied: 'העתקה', copy_failed: 'העתקה נכשלה', opened: 'פתיחה', returned: 'חזרה עם תשובה' }[d.step]}${d.app ? ` (${he.external[d.app]})` : ''}`;
    case 'lesson_done': return d.repeat ? 'בחר לחזור על השיעור' : `סיום שיעור${d.pace === 'hard' ? ' (היה קשה)' : d.pace === 'smooth' ? ' (הלך חלק)' : ''}`;
    case 'check': return 'passed' in d ? `קיצור דרך ${d.level}: ${d.passed ? 'דילג קדימה' : `נשאר במקום (${d.wrong} תשובות שגויות)`}` : `קיצור דרך: ${d.app ? 'יש לו אפליקציית AI' : 'אין לו עדיין אפליקציית AI'}`;
    case 'speech': return { mic: 'דיבור במקום כתיבה', read: 'הקראה', mic_error: 'המיקרופון לא עבד' }[d.kind];
    case 'setting': return 'שינוי הגדרה';
    case 'question_sent': return `שאלה שנשלחה אליך: "${d.text}"`;
    case 'google_linked': return 'חיבור Google';
    default: return type;
  }
}
const STUCK = (e) => e.type === 'idle' || e.type === 'help_open' || e.type === 'back' || e.data.kind === 'mic_error' || (e.type === 'external' && e.data.step === 'copy_failed');
const time = (ts) => new Date(ts).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const length = (ms) => (ms < 90000 ? `${Math.round(ms / 1000)} שניות` : `${Math.round(ms / 60000)} דקות`);

function table(head, rows) { return el('table', {}, el('thead', {}, el('tr', {}, head.map((x) => el('th', { textContent: x })))), el('tbody', {}, rows)); }

function person(l, events, i) {
  const p = l.state.profile || {}, done = Object.keys(l.state.done || {});
  const who = [options.work[p.work], p.occupation, options.age[p.age]].filter(Boolean).join(', ') || 'בלי תשובות היכרות';
  const stops = new Map();
  for (const e of events) {
    const s = stops.get(e.screen) || { ms: 0, idle: 0, help: 0, back: 0 };
    if (e.type === 'step_done') s.ms += e.data.ms || 0;
    if (e.type === 'idle') s.idle++; if (e.type === 'help_open') s.help++; if (e.type === 'back') s.back++;
    stops.set(e.screen, s);
  }
  const top = [...stops].filter(([, s]) => s.idle || s.help || s.back).sort((a, b) => (b[1].idle * 2 + b[1].help * 3 + b[1].back) - (a[1].idle * 2 + a[1].help * 3 + a[1].back)).slice(0, 6);
  const questions = events.filter((e) => e.type === 'question_sent');
  const last = [...events].reverse().find((e) => e.type === 'screen');
  const title = l.name || l.email ? [l.name, l.email].filter(Boolean).join(' · ') : `${l.tester ? 'בדיקה' : 'אורח'} ${i}`;
  return el('section', {}, el('h2', { textContent: title }), el('p', { className: 'soft', textContent: who }),
    el('dl', {}, [['התחיל', time(l.created_at)], ['פעילות אחרונה', time(l.updated_at)], ['טלפון', l.state.look === 'ios' ? 'מראה אייפון' : 'מראה אנדרואיד'], ['ניסיון עם AI', options.experience[p.experience] || 'לא ענה'], ['סיים', done.map((id) => fill(he.lessons[id]?.title || id)).join(', ') || 'עוד לא סיים שיעור'], ['ניסיונות ב-AI חיצוני', l.state.external || 0], ['המסך האחרון', last ? screenName(last.screen) : '']].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])),
    questions.length > 0 && [el('h2', { textContent: 'שאלות ששלח אליך' }), el('ul', {}, questions.map((e) => el('li', { textContent: `${e.data.text} (${screenName(e.screen)})` })))],
    el('h2', { textContent: 'איפה נעצר' }),
    top.length ? table(['מסך', 'ביקש עזרה', 'עצירות', 'חזר אחורה', 'זמן במסך'], top.map(([s, x]) => el('tr', {}, [screenName(s), x.help, x.idle, x.back, length(x.ms)].map((v) => el('td', { textContent: v }))))) : el('p', { textContent: 'אין סימנים לעצירה.' }),
    el('details', {}, el('summary', { textContent: 'כל מה שקרה, לפי הסדר' }), table(['מתי', 'מסך', 'מה קרה'], events.filter((e) => e.type !== 'step_done').map((e) => el('tr', { className: STUCK(e) ? 'stuck' : '' }, [time(e.ts), screenName(e.screen), e.type === 'screen' ? 'כניסה למסך' : eventText(e)].map((v) => el('td', { textContent: v })))))));
}

async function load(key) {
  const r = await fetch('/api/admin', { headers: { 'x-admin-key': encodeURIComponent(key) === key ? key : '' } }).catch(() => null);
  if (!r) return login('אין חיבור לאינטרנט. נסה שוב בעוד רגע.');
  if (r.status === 403) return login('הסיסמה לא נכונה.');
  if (r.status === 429) return login('יותר מדי ניסיונות. אפשר לנסות שוב בעוד שעה.');
  if (!r.ok) return login('הנתונים לא נטענו. נסה שוב בעוד רגע.');
  try { sessionStorage.setItem('alai.admin', key); } catch { /* asks again next time */ }
  const { learners, events } = await r.json();
  const list = (group) => group.map((l, i) => person(l, events.filter((e) => e.learner_id === l.id), group.length - i));
  const real = learners.filter((l) => !l.tester && l.google), guests = learners.filter((l) => !l.tester && !l.google), mine = learners.filter((l) => l.tester);
  main.replaceChildren(el('h1', { textContent: 'איך הולך להם?' }), el('button', { className: 'button second', textContent: 'לרענן', onclick: () => load(key) }), el('p', {}),
    ...(real.length ? list(real) : [el('p', { textContent: 'עוד אף אחד לא התחבר. שולחים להם את הקישור, והם יופיעו כאן אחרי השיעור הראשון.' })]),
    ...(guests.length ? [el('details', {}, el('summary', { textContent: `עוד לא התחברו (${guests.length})` }), list(guests))] : []),
    ...(mine.length ? [el('details', {}, el('summary', { textContent: `הבדיקות שלי (${mine.length})` }), list(mine))] : []));
}
function login(message) {
  const input = el('input', { type: 'password', id: 'key', autocomplete: 'current-password' });
  input.style.cssText = 'width:100%;font:inherit;padding:.8rem;margin-bottom:1rem;border:2px solid var(--soft);border-radius:8px';
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); load(input.value.trim()); } }, el('label', { htmlFor: 'key', textContent: 'סיסמת מעקב' }), input, el('button', { className: 'button go', textContent: 'כניסה' }));
  main.replaceChildren(el('h1', { textContent: 'ALAI: מעקב' }), ...(message ? [el('p', { className: 'note', textContent: message })] : []), form);
}
let saved; try { saved = sessionStorage.getItem('alai.admin'); } catch { /* none */ }
saved ? load(saved) : login();
