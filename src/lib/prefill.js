// Passes an email between the sign-in and activation pages without putting it in
// the URL (where it would end up in history and server logs).
const KEY = 'flowedu_prefill_email';

export function rememberEmail(email) {
  try {
    if (email) sessionStorage.setItem(KEY, email);
  } catch {
    // Storage unavailable: the form simply starts empty.
  }
}

export function takeRememberedEmail() {
  try {
    const value = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return value ?? '';
  } catch {
    return '';
  }
}
