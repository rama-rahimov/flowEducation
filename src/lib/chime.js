'use client';

// Browsers start an AudioContext made without a click or key press as
// "suspended" (autoplay policy), so a chime for a message that arrives later
// stays silent. One shared context is created and resumed on the user's first
// interaction with the page; later chimes reuse it.
let sharedContext = null;

function getContext() {
  if (typeof window === 'undefined') return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  if (!sharedContext || sharedContext.state === 'closed') sharedContext = new AudioContext();
  return sharedContext;
}

/** Call once on the client: unlocks audio on the first click, tap or key press. */
export function unlockChimeOnGesture() {
  if (typeof window === 'undefined' || window.__flowChimeUnlock) return;
  window.__flowChimeUnlock = true;
  const events = ['pointerdown', 'keydown', 'touchend'];
  const unlock = () => {
    const context = getContext();
    if (!context) return;
    const done = () => {
      if (context.state === 'running') events.forEach((name) => window.removeEventListener(name, unlock, true));
    };
    if (context.state === 'suspended') context.resume().then(done).catch(() => {});
    else done();
  };
  events.forEach((name) => window.addEventListener(name, unlock, true));
}

function ring(context) {
  [880, 1320].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + index * 0.12;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.26);
  });
}

/** A short, soft two-tone chime made with Web Audio (no sound files needed). */
export function playChime() {
  try {
    const context = getContext();
    if (!context) return;
    if (context.state === 'suspended') {
      // Works if the page already had a user gesture; otherwise stays silent.
      context.resume().then(() => ring(context)).catch(() => {});
      return;
    }
    ring(context);
  } catch {
    // Sound is optional.
  }
}

/** The message sound is on unless the user turned it off in Settings. */
export function messageSoundOn(preferences) {
  return preferences?.notifications?.sound !== false;
}

/**
 * Several open FlowEdu tabs all receive the same message; only the first one
 * to see it plays the sound.
 */
export function claimChime(messageId) {
  if (!messageId) return true;
  try {
    const key = 'flowedu-last-chime';
    if (window.localStorage.getItem(key) === String(messageId)) return false;
    window.localStorage.setItem(key, String(messageId));
  } catch {
    // Private mode without storage: just play it.
  }
  return true;
}
