// Which lesson comes next, from the getting-to-know-you answers and the progress so far.
import { locale } from './i18n.js';
import { state, level, pace } from './state.js';

export const lessons = () => locale.lessons;
export function order() {
  const { work, interests = [] } = state.profile, L = lessons(), ids = Object.keys(L);
  const works = work === 'working' || work === 'both';
  const liked = ids.filter((id) => interests.includes(L[id].interest));
  const first = works ? ['intro_app', 'work_email', 'ai_what', 'ai_trust', 'ai_private', 'ai_open', ...liked.slice(0, 1), 'ai_how', 'work_quotes', 'work_summary'] : ['intro_app', liked[0] || 'home_letter', 'ai_what', 'ai_trust', 'ai_private', 'ai_open', liked[1], 'ai_how'];
  const rest = ids.filter((id) => id !== 'free_task' && (works || L[id].group !== 'work'));
  return [...new Set([...first.filter(Boolean), ...liked, 'ai_ask', 'ai_sources', 'ai_safe', ...rest, 'free_task'])];
}
export const nextLesson = () => order().find((id) => !state.done[id]) || 'free_task';
// Someone who struggled last time gets that lesson again first, once.
export const reviewLesson = () => { const id = state.review; return id && lessons()[id] && pace(id) === 'hard' ? id : null; };
// Offer the level check to people who likely know the basics already.
export function offerCheck() {
  const lv = level(); if (lv >= 2 || state.checked?.[lv + 1]) return null;
  const p = state.profile, done = Object.keys(state.done);
  const likely = p.experience === 'uses' || p.experience === 'tried' || p.age === 'under55' || (done.length >= 2 && done.slice(-2).every((id) => pace(id) === 'smooth'));
  return likely ? lv + 1 : null;
}
