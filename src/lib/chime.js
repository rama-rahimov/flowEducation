'use client';

/** A short, soft two-tone chime made with Web Audio (no sound files needed). */
export function playChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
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
    window.setTimeout(() => context.close().catch(() => {}), 800);
  } catch {
    // Sound is optional (the browser may block audio before the first click).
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
