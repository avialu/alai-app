import { t, fill, locale, setGender, setLanguage } from './i18n.js';
import { state, save, level, adopt, shared, LEVEL_ONE, LEVEL_TWO, pace, note } from './state.js';
import { post, config, demo } from './api.js';
import { track, enterScreen, flush, whenIdle } from './track.js';
import { canListen, canSpeak, listen, speak, stop } from './speech.js';

const ICONS = {
  back: '<path d="M9 5l7 7-7 7"/>', next: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', lessons: '<path d="M4 5.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 5.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.2"/>',
  read: '<path d="M4 9.5v5h3.5L12 18V6L7.500 9.5z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', size: '<path d="M3 18l4.500-12L12 18M4.500 14.500h6M14 18l3-7.500L20 18M15 15.500h4"/>',
  edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z M14 7l3 3"/>', search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
  mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
};
const $ = (id) => document.getElementById(id);
const main = $('main'), help = $('help');
const EXTERNAL_URLS = { chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/', claude: 'https://claude.ai/' };
let hint = 'welcome', cfg = null, run = null, stopMic = null;

// ---------- DOM ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
// Fixed drawings from ICONS only, never text from people or the AI.
function icon(name) { const s = document.createElement('span'); s.className = `icon ${name}`; s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`; return s; }
// A row in a list, as in a phone's settings screen. Rows always sit inside group().
const key = (text, onclick, cls = '', small) => h('button', { type: 'button', class: `row ${cls}`, onclick }, h('span', { class: 'label' }, text, small && h('small', {}, small)), icon('check'), icon('next'));
const group = (...rows) => h('div', { class: 'group' }, rows);
const go = (text, fn) => h('button', { type: 'button', class: 'button go', onclick: fn }, text);
const second = (text, fn) => h('button', { type: 'button', class: 'button second', onclick: fn }, text);
const link = (text, onclick) => h('button', { type: 'button', class: 'link', onclick }, text);
const p = (text, cls) => h('p', { class: cls }, text);
const list = (items, tag = 'ul') => h(tag, { class: 'plain' }, items.map((x) => h('li', {}, fill(x))));
const aiBox = (text, waiting) => h('div', { class: 'bubble ai' }, h('span', { class: 'who' }, 'AI'), h('span', { class: waiting && 'waiting' }, text));
const myBox = (text) => h('div', { class: 'bubble me' }, h('span', { class: 'sr' }, t('you_label')), text);
const card = (...kids) => h('div', { class: 'card' }, kids);
const docBox = (text, label = t('document_title')) => h('div', { class: 'card doc' }, h('span', { class: 'who' }, label), text);
const announce = (text) => { $('live').textContent = text; };

let boxes = 0;
function writingBox({ value = '', placeholder = '', label, rows, onEnter }) {
  const errorId = `box-error-${boxes += 1}`;
  const box = rows === 1 ? h('input', { type: 'text', value, placeholder, 'aria-label': label, 'aria-describedby': errorId, maxlength: 80, autocomplete: 'off', enterkeyhint: 'next', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter?.(); } } })
    : h('textarea', { value, placeholder, 'aria-label': label, 'aria-describedby': errorId, maxlength: 3000 });
  const error = h('p', { class: 'note', id: errorId, role: 'alert', hidden: true });
  const micText = h('span', {}, t('mic'));
  const micOff = () => { stopMic = null; mic.classList.remove('on'); micText.textContent = t('mic'); };
  const mic = canListen && !demo && h('button', { type: 'button', class: 'button mic', onclick: () => {
    if (stopMic) return stopMic();
    stop(); error.hidden = true;
    const before = box.value && !box.dataset.ready ? `${box.value} ` : '';
    mic.classList.add('on'); micText.textContent = t('mic_on'); track('speech', { kind: 'mic' });
    try {
      stopMic = listen({
        onText: (x) => { box.value = before + x; delete box.dataset.ready; },
        onEnd: micOff,
        onError: () => { error.textContent = t('mic_error'); error.hidden = false; track('speech', { kind: 'mic_error' }); },
      });
    } catch { micOff(); }
  } }, icon('mic'), micText);
  // A ready-made message is replaced when the person speaks, and kept when they type.
  if (value) box.dataset.ready = '1';
  box.addEventListener('input', () => { delete box.dataset.ready; error.hidden = true; });
  const complain = () => { error.textContent = t('empty_message'); error.hidden = false; box.focus(); };
  return { el: h('div', {}, box, mic, error), box, complain };
}

function show(name, hintKey, ...nodes) {
  stopMic?.(); stop();
  hint = hintKey;
  enterScreen(name);
  main.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  // Lesson steps show their name in the top bar, so a screen reader gets it as the heading here.
  if (!main.querySelector('h1')) main.prepend(h('h1', { class: 'sr' }, barTitle()));
  const heading = main.querySelector('h1').textContent;
  document.title = heading === 'ALAI' ? heading : `${heading} | ALAI`;
  drawFrame();
  scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

// ---------- Frame: logo, tools, help ----------
function screenText() {
  const copy = main.cloneNode(true);
  copy.querySelectorAll('[hidden], textarea, input').forEach((x) => x.remove());
  copy.querySelectorAll('button, p, h1, h2, li, div, span').forEach((x) => x.append('\n'));
  return copy.textContent.replace(/\n\s*\n+/g, '\n').trim();
}
let reading = false;
const action = (name, label, onclick, cls = '') => h('button', { type: 'button', class: `action ${cls}`, onclick }, icon(name), h('span', {}, label));
const TABS = ['home', 'lessons', 'settings'];
const LESSON_STEPS = ['pick', 'setup', 'send', 'decide', 'fix', 'fixing', 'check', 'quiz', 'explain', 'external', 'external_steps', 'external_review', 'done'];

const currentLesson = () => { const [a, b] = location.hash.slice(2).split('/'); return a === 'lesson' ? locale.lessons[b] : null; };
const barTitle = () => (currentLesson() ? fill(currentLesson().title) : 'ALAI');
function drawFrame() {
  reading = false;
  const [a, , c = ''] = location.hash.slice(2).split('/');
  const tab = state.onboarded && (TABS.includes(a) ? a : !a && 'home');
  const inLesson = currentLesson(), title = barTitle();
  const read = canSpeak() && action('read', t('read_aloud'), () => {
    const set = (on) => { reading = on; read.replaceChildren(icon(on ? 'stop' : 'read'), h('span', {}, t(on ? 'stop_reading' : 'read_aloud'))); };
    if (reading) { stop(); return set(false); }
    set(true); track('speech', { kind: 'read' }); speak(screenText(), () => set(false));
  });
  $('top').replaceChildren(h('div', { class: 'bar' },
    h('div', { class: 'side' }, !tab && a ? h('button', { type: 'button', class: 'back', onclick: () => { track('back'); history.back(); } }, icon('back'), t('back'))
      : !state.onboarded && action('size', t('bigger_text'), () => setSize((state.size + 1) % 3))),
    h('div', { class: 'title', dir: title === 'ALAI' ? 'ltr' : null }, title),
    h('div', { class: 'side end' }, read, action('help', t('help_button'), openHelp, 'help'))));
  if (inLesson) {
    const n = inLesson.rounds?.length;
    const part = c.startsWith('round-') ? (Number(c.slice(6)) + 1) / (n + 2) : c === 'done' ? 1 : n ? (n + 1) / (n + 2) : (LESSON_STEPS.indexOf(c) + 1) / LESSON_STEPS.length;
    $('top').append(bar(part));
  }
  $('bottom').hidden = !tab;
  $('bottom').replaceChildren(h('nav', { class: 'tabs', 'aria-label': t('menu') }, TABS.map((x) => {
    const el = action(x, t(`tab_${x}`), () => nav(x)); if (x === tab) el.setAttribute('aria-current', 'page'); return el;
  })));
}
function setLook(look) { state.look = look; document.documentElement.dataset.look = look; paintStatusBar(); }
// The phone's status bar takes the colour of the top bar, in the current look and in light or dark.
function paintStatusBar() { for (const m of document.querySelectorAll('meta[name="theme-color"]')) if (matchMedia(m.media).matches) m.content = getComputedStyle($('top')).backgroundColor; }
function setSize(n) { state.size = n; document.documentElement.dataset.size = n; track('setting', { size: n }); save(); }
whenIdle(() => { const b = $('top').querySelector('.help'); b?.classList.remove('nudge'); void b?.offsetWidth; b?.classList.add('nudge'); });

// ---------- Help, from any screen. Every answer is written in the locale file ----------
function openHelp() {
  stop(); track('help_open');
  if (location.hash.startsWith('#/lesson/') && run?.id) note(run.id, 'help');
  const out = h('div', { 'aria-live': 'polite' });
  const chips = group(locale.ui.help_chips.map((c) => key(fill(c.q), () => {
    chips.hidden = true;
    const result = (clear) => track('help_result', { topic: c.topic, source: 'fixed', clear });
    const after = group(key(t('help_yes'), () => { result('yes'); help.close(); }), key(t('help_no'), () => { result('no'); out.replaceChildren(); chips.hidden = false; chips.querySelector('button').focus(); ask.scrollIntoView({ block: 'end' }); }));
    const title = h('h2', { tabindex: -1 }, fill(c.q));
    out.replaceChildren(title, h('div', { class: 'card doc' }, fill(c.a, { hint: fill(locale.hints[hint]) })), after);
    title.focus(); help.scrollTo(0, 0);
  })));
  const ask = askBuilder();
  help.replaceChildren(
    h('div', { class: 'head' }, h('h1', { id: 'help-title' }, t('help_title')), h('button', { type: 'button', class: 'back', onclick: () => help.close() }, t('close'))),
    p(t('help_intro'), 'soft'), out, chips, ask);
  help.showModal();
}
help.addEventListener('close', () => { stopMic?.(); stop(); });

// The only text from the person that leaves the device, and only when they press the button.
function askBuilder() {
  const w = writingBox({ placeholder: t('help_placeholder'), label: t('help_ask_title') });
  const status = h('div', { 'aria-live': 'polite' });
  const b = second(t('help_share'), async () => {
    const text = w.box.value.trim(); if (!text) return w.complain();
    b.disabled = true; status.replaceChildren();
    try {
      await post('events', { events: [{ type: 'question_sent', ts: Date.now(), screen: location.hash.slice(2) || 'welcome', data: { text: text.slice(0, 600) } }] });
      box.replaceChildren(p(t('help_shared'), 'note'));
    } catch { b.disabled = false; status.replaceChildren(p(t('help_share_failed'), 'note')); }
  });
  const box = h('div', {}, h('h2', {}, t('help_ask_title')), p(t('help_ask_body'), 'soft'), w.el, b, status);
  return box;
}

const privacyLink = () => h('a', { class: 'link', href: 'privacy.html' }, t('privacy_link'));

// ---------- Welcome and onboarding ----------
function welcome() {
  queueMicrotask(returningLink);
  show('welcome', 'welcome', h('img', { class: 'logo', src: 'icons/alai.svg', alt: '', width: 72, height: 72 }), h('h1', {}, t('welcome_title')), p(t('welcome_body')),
    p(t('tagline'), 'strong'),
    go(t('start'), () => { track('start'); nav('hello/0'); }), h('div', { id: 'returning' }), p(t(demo ? 'demo_note' : 'welcome_privacy'), 'soft small'), !demo && googleBlock(), privacyLink());
}
// Someone who already started on another device signs in here and carries on.
function returningLink() { const slot = $('returning'); if (slot && cfg?.googleClientId) slot.replaceChildren(link(t('signin_link'), () => nav('signin'))); }
// After the first lesson, a Google account is required to go on.
const needsAccount = () => !demo && !!cfg?.googleClientId && !state.linked && Object.keys(state.done).length > 0;
function account() {
  show('account', 'signin', h('h1', {}, t('account_title')), p(t('account_body')), googleBlock(false), retry(), privacyLink());
}
function signin() { show('signin', 'signin', h('h1', {}, t('signin_title')), p(t('signin_body')), cfg ? googleBlock(false) || signinFailed() : p(t('signin_loading'), 'soft'), retry()); }
const signinFailed = () => h('p', { class: 'note', role: 'alert' }, t('save_fail'));
const retry = () => second(t('account_retry'), () => location.reload());
const questions = () => locale.onboarding.filter((q) => !(q.computerOnly && isPhone)).filter((q) => !q.when || q.when.includes(state.profile.work));

function onboarding(i) {
  const qs = questions(), q = qs[i];
  if (!q) return finishOnboarding();
  const next = (value) => {
    if (value !== undefined) state.profile[q.id] = value;
    if (q.id === 'phone' && value) setLook(value === 'iphone' ? 'ios' : 'android');
    if (q.id === 'gender') setGender(state.profile.gender);
    save(); nav(`hello/${i + 1}`);
  };
  let body;
  if (q.text) {
    const submit = () => (w.box.value.trim() ? next(w.box.value.trim()) : w.complain());
    const w = writingBox({ value: state.profile[q.id] || '', placeholder: q.placeholder, label: fill(q.title), rows: 1, onEnter: submit });
    body = [w.el, go(t('next'), submit)];
  } else if (q.multi) {
    const chosen = new Set(state.profile[q.id] || []);
    body = [group(q.options.map(([id, label]) => {
      const b = key(fill(label), () => { chosen.has(id) ? chosen.delete(id) : chosen.add(id); b.setAttribute('aria-pressed', chosen.has(id)); });
      b.setAttribute('aria-pressed', chosen.has(id));
      return b;
    })), go(t('next'), () => next([...chosen]))];
  } else body = group(q.options.map(([id, label, small]) => key(fill(label), () => next(id), 'nav', small)));
  show(`hello/${q.id}`, 'onboarding', p(t('question_of', { n: i + 1, total: qs.length }), 'soft small'), bar((i + 1) / qs.length),
    h('h1', {}, fill(q.title)), q.body && p(fill(q.body)), body, link(t('skip'), () => next()));
}
const bar = (x) => h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(x * 100)}%` }));
function finishOnboarding() {
  if (state.profile.age === '75+' && state.size === 0) setSize(1);
  state.onboarded = true; save();
  location.replace('#/home');
}

// ---------- Home and lessons ----------
const lessons = () => locale.lessons;
function order() {
  const { work, interests = [] } = state.profile, L = lessons(), ids = Object.keys(L);
  const works = work === 'working' || work === 'both';
  const liked = ids.filter((id) => interests.includes(L[id].interest));
  const first = works ? ['intro_app', 'work_email', 'ai_what', 'ai_trust', 'ai_private', 'ai_open', ...liked.slice(0, 1), 'ai_how', 'work_quotes', 'work_summary'] : ['intro_app', liked[0] || 'home_letter', 'ai_what', 'ai_trust', 'ai_private', 'ai_open', liked[1], 'ai_how'];
  const rest = ids.filter((id) => id !== 'free_task' && (works || L[id].group !== 'work'));
  return [...new Set([...first.filter(Boolean), ...liked, 'ai_ask', 'ai_sources', 'ai_safe', ...rest, 'free_task'])];
}
const nextLesson = () => order().find((id) => !state.done[id]) || 'free_task';
// Someone who struggled last time gets that lesson again first, once.
const reviewLesson = () => { const id = state.review; return id && lessons()[id] && pace(id) === 'hard' ? id : null; };
// Offer the level check to people who likely know the basics already.
function offerCheck() {
  const lv = level(); if (lv >= 2 || state.checked?.[lv + 1]) return null;
  const p = state.profile, done = Object.keys(state.done);
  const likely = p.experience === 'uses' || p.experience === 'tried' || p.age === 'under55' || (done.length >= 2 && done.slice(-2).every((id) => pace(id) === 'smooth'));
  return likely ? lv + 1 : null;
}

function levelBlock() {
  const now = level();
  const need = now === 0 ? LEVEL_ONE : LEVEL_TWO, missing = need.filter((id) => !state.done[id]).map((id) => `"${fill(lessons()[id].title)}"`);
  const line = now === 2 ? locale.ui.level_next[2] : t('level_next_core', { names: missing.join(', ') });
  return [h('h2', {}, t('level_title')), card(h('ol', { class: 'levels' }, locale.ui.level_names.map((name, i) =>
    h('li', { class: i <= now && 'on', 'aria-current': i === now && 'step' }, fill(name), i === 3 && h('div', {}, t('level_later'))))), p(line, 'soft'))];
}
function home() {
  const again = reviewLesson(), id = again || nextLesson(), l = lessons()[id], first = !Object.keys(state.done).length, check = offerCheck();
  show('home', 'home', h('h1', {}, t(first ? 'home_title_first' : 'home_title')),
    check && card(h('h2', {}, t('check_offer_title')), p(t('check_offer_body')), second(t('check_offer_go'), () => nav(`check/${check}`))),
    card(h('span', { class: 'soft small' }, again ? t('pace_review_label') : `${t('recommended')} (${t('minutes', { n: l.minutes })})`), h('h2', {}, fill(l.title)), p(fill(l.intro)), go(t('start_lesson'), () => nav(`lesson/${id}`))),
    second(t('all_lessons'), () => nav('lessons')), levelBlock());
}
function allLessons() {
  const works = ['working', 'both'].includes(state.profile.work);
  const groups = works ? ['work', 'home', 'ai', 'free'] : ['home', 'ai', 'free', 'work'];
  const lv = level();
  show('lessons', 'lessons', h('h1', {}, t('lessons_title')), lv < 2 && group(key(t('check_row'), () => nav(`check/${lv + 1}`), 'nav', t('check_row_small'))), groups.map((g) => [h('h2', {}, t(`group_${g}`)), group(Object.entries(lessons()).filter(([, l]) => l.group === g).map(([id, l]) =>
      key(fill(l.title), () => nav(`lesson/${id}`), 'nav', state.done[id] ? `✓ ${t('lesson_done_mark')}` : t('minutes', { n: l.minutes }))))]), coursesBlock());
}
function settings() {
  // Changes in place, so the screen does not jump away from what was pressed.
  const pick = (options, current, set) => {
    const rows = options.map(([id, label, small]) => key(fill(label), () => { set(id); mark(id); }, '', small));
    const mark = (id) => rows.forEach((b, i) => b.setAttribute('aria-pressed', options[i][0] === id));
    mark(current);
    return group(rows);
  };
  show('settings', 'settings', h('h1', {}, t('settings_title')), h('h2', {}, t('settings_text')), pick(locale.ui.settings_sizes.map((s, i) => [i, s]), state.size, setSize),
    h('h2', {}, t('settings_look')), pick(locale.ui.settings_looks, state.look, (x) => { setLook(x); track('setting', { look: x }); save(); }),
    link(t('settings_redo'), () => nav('hello/0')), privacyLink());
}

// ---------- A lesson ----------
function variantOf(l) {
  if (!l.variants) return null;
  const job = state.profile.occupation || '';
  const match = locale.occupations.find(([id, re]) => l.variants[id] && re.test(job));
  return l.variants[match?.[0]] || l.variants.general;
}
// The steps each kind of lesson has. An address with any other step goes to the start of the lesson.
const stepsOf = (l) => (l.rounds ? ['round-n', 'explain', 'done'] : l.setup ? ['pick', 'setup', 'explain', 'done'] : Object.keys(steps).filter((x) => x !== 'pick' && x !== 'setup' && (x !== 'quiz' || l.quiz)));
function lesson(id, step) {
  const l = lessons()[id];
  if (!l) return nav('home');
  const first = l.rounds ? 'round-0' : l.setup ? 'pick' : 'send';
  if (!step) return location.replace(`#/lesson/${id}/${first}`);
  if (run?.id !== id || step === first) {
    const v = variantOf(l);
    run = { id, l, v, message: (run?.id === id && run.message) || fill(v?.message || ''), answer: fill(v?.fallback || '') };
  }
  // After a reload the learner's own text is gone, so start that lesson again.
  if (run.v && !run.message && step.startsWith('external')) return location.replace(`#/lesson/${id}/${first}`);
  if (!stepsOf(l).includes(step.replace(/\d+$/, 'n'))) return location.replace(`#/lesson/${id}/${first}`);
  if (step.startsWith('round-')) return roundStep(Number(step.slice(6)));
  steps[step]();
}
const to = (step) => nav(`lesson/${run.id}/${step}`);
const skipExternal = () => (run.v.fallback ? link(t('external_skip'), () => to('done')) : link(t('home'), () => nav('home')));
const place = (step) => `lesson/${run.id}/${step}`;

// One of the three decisions, with its own colour and drawing.
function decision(choice, drawing, next) {
  const row = key(t(`decide_${choice}`), () => { track('decision', { choice }); to(next); }, 'nav');
  const tile = icon(drawing); tile.classList.add('tile');
  row.prepend(tile);
  return row;
}
function quizButtons(options, note_, after, onAnswer = () => {}) {
  const box = h('div', {}), out = h('div', {});
  const buttons = options.map(([label, right]) => key(fill(label), (e) => {
    track('quiz', { right });
    onAnswer(right);
    buttons.forEach((b) => { b.disabled = true; });
    e.currentTarget.classList.add('chosen');
    const next = go(t('quiz_continue'), after);
    out.append(h('div', { class: 'note', id: 'quiz-note' }, fill(note_)), next);
    // The pressed button is now disabled, so focus moves on. A screen reader reads the explanation with the button.
    next.setAttribute('aria-describedby', 'quiz-note');
    next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'end' });
  }, 'yours'));
  box.append(group(buttons), out);
  return box;
}
function roundStep(i) {
  const { l } = run, r = l.rounds[i];
  if (!r) return to('explain');
  const after = () => to(i + 1 < l.rounds.length ? `round-${i + 1}` : 'explain');
  show(place(`round-${i}`), 'quiz', i === 0 ? p(fill(l.intro)) : p(t('question_of', { n: i + 1, total: l.rounds.length }), 'soft small'),
    r.message ? [myBox(fill(r.message)), h('h2', {}, fill(r.ask))] : r.answer ? [myBox(fill(r.ask)), aiBox(fill(r.answer))] : h('h2', { style: 'margin-top:.5rem' }, fill(r.ask)), quizButtons(r.options, r.note, after, (right) => note(run.id, right ? 'right' : 'wrong')));
}

// The learner's own task has no prepared answer, so it goes straight to their own AI.
function freeTask() {
  const w = writingBox({ value: run.message, label: t('free_say') });
  show(place('send'), 'send_free', p(fill(run.l.intro)), h('h2', {}, t('free_say')), w.el,
    go(t('next'), () => { const x = w.box.value.trim(); if (!x) return w.complain(); run.message = x; to('external'); }),
    h('h2', {}, t('free_ideas_title')), group(locale.ui.free_ideas.map((x) => key(x, () => { w.box.value = x; w.box.dataset.ready = '1'; w.box.scrollIntoView({ block: 'center' }); }))));
}
const steps = {
  send() {
    const { l, v } = run;
    if (!v.fallback) return freeTask();
    show(place('send'), 'send', p(fill(l.intro)), v.doc && docBox(v.doc),
      h('h2', {}, t('you_say')), p(t('edit_hint'), 'soft'), myBox(run.message), go(t('send'), () => to('decide')));
  },
  decide() {
    show(place('decide'), 'decide', myBox(run.message), aiBox(run.answer), p(t('ai_sample'), 'soft small'), h('h2', {}, t('decide_title')),
      group(decision('ok', 'check', run.l.quiz ? 'quiz' : 'explain'), decision('fix', 'edit', 'fix'), decision('check', 'search', 'check')));
    main.querySelector('.ai').scrollIntoView({ block: 'start' });
  },
  fix() {
    const w = writingBox({ placeholder: t('fix_placeholder'), label: t('fix_title') });
    const ask = (x) => { run.fix = x; to('fixing'); };
    show(place('fix'), 'fix', h('h1', {}, t('fix_title')), group(locale.ui.fix_chips.map((c) => key(c, () => ask(c), 'nav'))), w.el,
      go(t('fix_show'), () => (w.box.value.trim() ? ask(w.box.value.trim()) : w.complain())));
  },
  fixing() {
    if (!run.fix) return location.replace(`#/${place('fix')}`);
    show(place('fixing'), 'fixing', h('h1', {}, t('fixing_title')), aiBox(run.answer), myBox(t('fix_prefix') + run.fix), p(t('fixing_body')), go(t('next'), () => to(run.l.quiz ? 'quiz' : 'explain')));
  },
  check() {
    show(place('check'), 'check', h('h1', {}, t('check_title')), list(run.l.check), run.v.doc && docBox(run.v.doc), aiBox(run.answer), go(t('check_back'), () => to(run.l.quiz ? 'quiz' : 'explain')));
  },
  quiz() { show(place('quiz'), 'quiz', h('h1', {}, fill(run.l.quiz.q)), quizButtons(run.l.quiz.options, run.l.quiz.note, () => to('explain'), (right) => note(run.id, right ? 'right' : 'wrong'))); },
  explain() { show(place('explain'), 'explain', h('h1', {}, t('explain_title')), list(run.l.explain), go(t('next'), () => to(run.l.rounds || run.l.setup || !run.v.fallback ? 'done' : 'external'))); },
  pick() {
    const S = locale.setup;
    show(place('pick'), 'pick', p(fill(run.l.intro)), h('h2', {}, fill(S.pick_title)), p(fill(S.pick_body), 'soft'),
      group(Object.entries(locale.external).map(([id, name]) => key(name, () => { run.ext = id; state.profile.ai_app = id; save(); track('external', { app: id, step: 'setup_chosen' }); to('setup'); }, 'nav'))));
  },
  setup() {
    const S = locale.setup, id = run.ext || state.profile.ai_app || 'chatgpt', name = locale.external[id], app = locale.apps[id];
    const device = isPhone ? (state.look === 'ios' ? 'ios' : 'android') : 'computer';
    const note = h('div', { 'aria-live': 'polite' });
    show(place('setup'), 'setup', h('h1', {}, fill(S.steps_title, { name })),
      device === 'android' && id === 'gemini' && p(fill(S.gemini_android), 'note'),
      h('ol', { class: 'plain' }, S[device].map((x) => h('li', {}, fill(x, { search: app.search, maker: app.maker })))),
      myBox(S.first_message),
      second(S.copy, async () => { let ok = true; try { await navigator.clipboard.writeText(S.first_message); } catch { ok = false; } note.replaceChildren(p(t(ok ? 'external_copied' : 'external_copy_fail'), 'note')); }), note,
      device === 'computer' && h('a', { class: 'button second', href: EXTERNAL_URLS[id], target: '_blank', rel: 'noopener', onclick: () => { track('external', { app: id, step: 'setup_opened' }); flush(); } }, fill(S.open_site, { name })),
      go(S.done, () => { track('external', { app: id, step: 'setup_done' }); to('explain'); }),
      link(S.stuck, () => { track('external', { app: id, step: 'setup_stuck' }); openHelp(); }), link(S.other, () => to('pick')));
  },
  external() {
    show(place('external'), 'external', h('h1', {}, t('external_title')), p(t('external_body')),
      group(Object.entries(locale.external).map(([id, name]) => key(name, () => { run.ext = id; track('external', { app: id, step: 'chosen' }); to('external_steps'); }, 'nav yours'))),
      p(t('external_hint'), 'soft'), skipExternal());
  },
  external_steps() {
    const name = locale.external[run.ext] || locale.external.chatgpt;
    const message = `${run.message}${run.v.doc ? `\n\n${run.v.doc}` : ''}`;
    const note = h('div', { 'aria-live': 'polite' });
    show(place('external_steps'), 'external_steps', h('h1', {}, t('external_steps_title', { name })), docBox(message, t('external_message')),
      h('ol', { class: 'plain' },
        h('li', {}, second(t('external_copy'), async () => { let ok = true; try { await navigator.clipboard.writeText(message); } catch { ok = false; } note.replaceChildren(p(t(ok ? 'external_copied' : 'external_copy_fail'), 'note')); track('external', { step: ok ? 'copied' : 'copy_failed' }); }), note),
        h('li', {}, h('a', { class: 'button second', href: EXTERNAL_URLS[run.ext] || EXTERNAL_URLS.chatgpt, target: '_blank', rel: 'noopener', onclick: () => { track('external', { app: run.ext, step: 'opened' }); flush(); } }, t('external_open', { name }))),
        h('li', {}, p(t('external_paste_howto', { name }))),
        run.fix && h('li', {}, p(t('external_then_fix')), myBox(t('fix_prefix') + run.fix))),
      go(t('external_return'), () => {
        if (!run.returned) { run.returned = true; track('external', { app: run.ext, step: 'returned' }); state.external += 1; save(); }
        to('external_review');
      }), link(t('external_stuck'), openHelp), skipExternal());
  },
  external_review() {
    show(place('external_review'), 'external_review', h('h1', {}, t('external_review_title')), p(t('external_review_body')), list(run.l.check), p(t('external_review_fix'), 'soft'),
      go(t('external_review_done'), () => to(run.v.fallback ? 'done' : 'explain')));
  },
  done() {
    const before = level(), isNew = !state.done[run.id];
    const how = pace(run.id);
    if (isNew) { state.done[run.id] = Date.now(); track('lesson_done', { lesson: run.id, pace: how }); flush(); }
    state.review = how === 'hard' && state.review !== run.id ? run.id : null; save();
    const again = state.review === run.id;
    const now = level(), next = nextLesson();
    show(place('done'), 'done', h('h1', {}, t('lesson_done_title')), now > before && p(t('level_up', { name: fill(locale.ui.level_names[now]) }), 'note strong'),
      p(t('lesson_done_body')), card(h('strong', {}, fill(run.l.takeaway))),
      needsAccount() ? go(t('account_go'), () => nav('account')) : again ? go(t('pace_again', { name: fill(run.l.title) }), () => { state.stats[run.id] = { right: 0, wrong: 0, help: 0 }; state.review = null; save(); track('lesson_done', { lesson: run.id, repeat: true }); nav(`lesson/${run.id}`); })
        : go(`${t('another')}: ${fill(lessons()[next].title)}`, () => nav(`lesson/${next}`)),
      !needsAccount() && again && second(`${t('another')}: ${fill(lessons()[next].title)}`, () => nav(`lesson/${next}`)),
      !needsAccount() && how === 'smooth' && offerCheck() && card(h('h2', {}, t('check_offer_title')), p(t('check_offer_body')), second(t('check_offer_go'), () => nav(`check/${offerCheck()}`))),
      !needsAccount() && [second(t('home'), () => nav('home')), googleBlock()], levelBlock(), now >= 1 && now > before && coursesBlock());
  },
};

// ---------- Level check: lets people who already know the material move ahead ----------
let checkRun = null;
function levelCheck(n, step = '') {
  const c = locale.checks[n];
  if (!c) return nav('home');
  if (!step.startsWith('q-')) { if (step !== 'result' || !checkRun) checkRun = { n, wrong: 0, app: false }; if (step !== 'result') return location.replace(`#/check/${n}/q-0`); }
  if (step === 'result') return checkResult(c);
  const i = Number(step.slice(2)), r = c.rounds[i];
  if (!r) return location.replace(`#/check/${n}/result`);
  const after = () => nav(`check/${n}/q-${i + 1}`);
  const options = r.app ? r.options.map(([label], k) => [label, true, k]) : r.options;
  const body = r.app ? group(options.map(([label, , k]) => key(fill(label), () => { checkRun.app = k === 0; track('check', { level: n, app: checkRun.app }); after(); }, 'nav')))
    : quizButtons(r.options, r.note, after, (right) => { if (!right) checkRun.wrong += 1; });
  show(`check/${n}/q-${i}`, 'shortcut', i === 0 && [h('h1', {}, fill(c.title)), p(fill(c.intro))], p(t('question_of', { n: i + 1, total: c.rounds.length }), 'soft small'), bar((i + 1) / (c.rounds.length + 1)),
    r.message && myBox(fill(r.message)), h('h2', {}, fill(r.ask)), body);
}
function checkResult(c) {
  const passed = checkRun.wrong === 0, before = level();
  state.checked ||= {}; state.checked[checkRun.n] = Date.now();
  if (passed) {
    const ids = [...c.marks, ...(c.app && checkRun.app ? [c.app] : [])];
    ids.forEach((id) => { if (!state.done[id]) { state.done[id] = Date.now(); state.skipped ||= {}; state.skipped[id] = true; } });
  }
  save(); track('check', { level: checkRun.n, passed, wrong: checkRun.wrong }); flush();
  const now = level(), next = nextLesson();
  show(`check/${checkRun.n}/result`, 'done', h('h1', {}, t('check_result_title')),
    passed && p(t('check_skipped', { name: fill(locale.ui.level_names[now]) })),
    go(`${t('another')}: ${fill(lessons()[next].title)}`, () => nav(`lesson/${next}`)), second(t('home'), () => nav('home')), now > before && coursesBlock());
}
function coursesBlock() {
  const lv = level(), list = locale.courses.filter((x) => lv >= x.from);
  if (!list.length) return null;
  return [h('h2', {}, t('learn_more_title')), p(t('learn_more_body'), 'soft'), h('div', { class: 'group' }, list.map((x) =>
    h('a', { class: 'row nav', href: x.url, target: '_blank', rel: 'noopener', onclick: () => track('external', { step: 'course', url: x.url }) },
      h('span', { class: 'label' }, x.name, h('small', {}, `${x.level} · ${x.facts}`)), icon('next'))))];
}

// ---------- Optional Google sign-in, offered after a finished lesson ----------
function googleBlock(heading = true) {
  if (!cfg?.googleClientId) return null;
  if (state.linked) return p(t('save_done'), 'soft');
  const slot = h('div', { class: 'google', 'aria-live': 'polite' }, p(t('signin_loading'), 'soft'));
  const box = h('div', {}, heading && [h('h2', {}, t('save_title')), p(t('save_body'))], slot);
  loadGoogle().then(() => {
    google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: async ({ credential }) => {
      try { const r = await post('google', { credential, state: shared() }); adopt(r.learnerId, r.state); track('google_linked'); setGender(state.profile.gender); setSize(state.size); box.replaceChildren(p(t('save_done'), 'note'), !heading && go(t('next'), () => nav(state.onboarded ? 'home' : 'hello/0')) || ''); }
      catch { box.append(p(t('save_fail'), 'note')); }
    } });
    slot.replaceChildren();
    google.accounts.id.renderButton(slot, { size: 'large', text: 'continue_with', locale: locale.code, width: 300 });
  }).catch(() => { if (heading) box.remove(); else slot.replaceChildren(signinFailed()); }); // only the sign-in screens depend on it
  return box;
}
let googleLib;
const loadGoogle = () => (googleLib ||= new Promise((ok, no) => {
  document.head.append(h('script', { src: 'https://accounts.google.com/gsi/client', async: true, onload: ok, onerror: no }));
  setTimeout(no, 15000); // a connection that hangs
}));

// ---------- Routing. Every step has an address, so the phone's back button works ----------
function nav(path) { const target = `#/${path}`; if (location.hash === target) route(); else location.hash = target; }
function route() {
  if (help.open) help.close();
  const [a, b, c] = location.hash.slice(2).split('/');
  if (a === 'hello') return onboarding(Number(b) || 0);
  if (a === 'signin') return signin();
  if (!state.onboarded) return welcome();
  if (needsAccount() && !(a === 'lesson' && c === 'done')) return account();
  if (a === 'lessons') return allLessons();
  if (a === 'settings') return settings();
  if (a === 'lesson') return lesson(b, c);
  if (a === 'check') return levelCheck(Number(b), c);
  return home();
}
const isPhone = /iPhone|iPod|Android.*Mobile/.test(navigator.userAgent);
setLanguage(state.lang); setLook(state.look || (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? 'ios' : 'android')); setGender(state.profile.gender);
document.documentElement.dataset.size = state.size;
addEventListener('hashchange', route);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintStatusBar);
addEventListener('alai-voices', drawFrame);
route();
config().then((c) => { cfg = c; returningLink(); if (location.hash === '#/signin') signin(); else if (needsAccount()) route(); });
