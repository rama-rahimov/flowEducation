'use client';

/**
 * Browser notifications for new messages.
 *
 * - Android Chrome refuses `new Notification()` ("Illegal constructor"): there
 *   notifications are shown through the service worker (`public/sw.js`).
 * - iPhone / iPad have notifications only for a site added to the Home Screen
 *   (iOS 16.4+) and opened from there; in Safari `Notification` is missing.
 * - Every browser hides notifications on a non-secure page (http on anything
 *   but localhost), for example the dev server opened by LAN IP on a phone.
 */

let registration = null;

export function registerNotificationWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) {
    return Promise.resolve(null);
  }
  if (registration) return Promise.resolve(registration);
  return navigator.serviceWorker
    .register('/sw.js')
    .then((value) => {
      registration = value;
      return value;
    })
    .catch(() => null);
}

function isIos() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

/**
 * Why notifications can or cannot be used here:
 * 'ok' | 'insecure' | 'ios-install' | 'unsupported'.
 */
export function notificationSupport() {
  if (typeof window === 'undefined') return 'unsupported';
  if (!window.isSecureContext) return 'insecure';
  if (typeof Notification === 'undefined') {
    return isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
  }
  return 'ok';
}

/** Shows a notification; returns false when the browser would not. */
export async function showNotification(title, { body, tag, url } = {}) {
  if (notificationSupport() !== 'ok' || Notification.permission !== 'granted') return false;
  const options = { body, tag, data: { url }, icon: '/icon-192.png', badge: '/badge-96.png' };
  try {
    const worker = registration ?? (await registerNotificationWorker());
    if (worker?.showNotification) {
      await worker.showNotification(title, options);
      return true;
    }
  } catch {
    // fall back to the page notification below
  }
  try {
    const notice = new Notification(title, options);
    notice.onclick = () => {
      window.focus();
      if (url) window.location.href = url;
    };
    return true;
  } catch {
    return false;
  }
}
