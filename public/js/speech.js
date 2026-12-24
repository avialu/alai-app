import { locale } from './i18n.js';

const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);
const synth = globalThis.speechSynthesis;
const voice = () => synth?.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(locale.code) || (locale.code === 'he' && v.lang.toLowerCase().startsWith('iw')));
// Voices load late on some phones. Hide the button only when we know there is no voice.
export const canSpeak = () => Boolean(synth) && (synth.getVoices().length === 0 || Boolean(voice()));
synth?.addEventListener?.('voiceschanged', () => dispatchEvent(new Event('alai-voices')));

export function stop() { synth?.cancel(); }
export function speak(text, onEnd) {
  stop();
  // Short pieces: long texts are cut off by some browsers.
  const parts = text.split(/(?<=[.!?:])\s+|\n+/).filter((s) => s.trim());
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = locale.speech; u.rate = 0.9;
    const v = voice(); if (v) u.voice = v;
    if (i === parts.length - 1) { u.onend = onEnd; u.onerror = onEnd; }
    synth.speak(u);
  });
  if (!parts.length) onEnd();
}

export function listen({ onText, onEnd, onError }) {
  const r = new Recognition();
  r.lang = locale.speech; r.interimResults = true; r.continuous = false;
  let failed = false;
  r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(' '));
  r.onerror = (e) => { failed = e.error !== 'aborted'; };
  r.onend = () => { onEnd(); if (failed) onError(); };
  r.start();
  return () => r.stop();
}
