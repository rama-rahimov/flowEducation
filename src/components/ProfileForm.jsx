'use client';

import { useEffect, useRef, useState } from 'react';
import { messageSoundOn, playChime } from '@/lib/chime';
import { notificationSupport, registerNotificationWorker } from '@/lib/notify';
import { patchJson, postJson } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';
import { LOCALES, LOCALE_NAMES } from '@/lib/i18n/config';
import { COUNTRIES } from '@/lib/countries';
import { browserTimeZone, timeZoneLabel, timeZoneOptions } from '@/lib/timezones';
import { planLabel } from '@/lib/plan';
import Avatar from '@/components/Avatar';
import SessionsCard from '@/components/SessionsCard';

function fullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
}

function toForm(user) {
  return {
    name: fullName(user) || user?.displayName || '',
    phone: user?.phone ?? '',
    country: user?.country ?? '',
    timezone: user?.timezone ?? (user?.role === 1 ? 'Asia/Baku' : 'Europe/Moscow'),
  };
}

/** Preferences after a partial change (notifications are merged, not replaced). */
function mergePreferences(base, patch) {
  return {
    ...base,
    ...patch,
    notifications: { ...(base?.notifications ?? {}), ...(patch?.notifications ?? {}) },
  };
}

/** The values `patch` changes, as they are in `base`: undoes a failed save. */
function previousValues(base, patch) {
  const result = {};
  if ('language' in patch) result.language = base?.language;
  if (patch.notifications) {
    result.notifications = {};
    Object.keys(patch.notifications).forEach((key) => {
      result.notifications[key] = base?.notifications?.[key];
    });
  }
  return result;
}

/** Password input with a show/hide eye. Shows only what the user typed. */
function PasswordInput({ id, value, onChange, placeholder, autoComplete, invalid }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-group flow-password-input">
      <input
        id={id}
        className={`form-control ${invalid ? 'is-invalid' : ''}`}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        spellCheck={false}
      />
      <button
        type="button"
        className="btn btn-outline-secondary flow-password-eye"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? t('profile.hidePassword') : t('profile.showPassword')}
        aria-pressed={visible}
        title={visible ? t('profile.hidePassword') : t('profile.showPassword')}
      >
        <i className={`fa-solid ${visible ? 'fa-eye' : 'fa-eye-slash'}`} aria-hidden="true"></i>
      </button>
    </div>
  );
}

function emptyToNull(value) {
  return value === '' ? null : value;
}

function splitName(value) {
  const parts = value.trim().split(/\s+/);
  if (parts.length === 0) return { firstName: null, lastName: null };
  if (parts.length === 1) return { firstName: parts[0], lastName: null };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

/** Resizes a picked photo to a small square JPEG so it can be stored with the profile. */
function resizeImage(file, size = 256) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
      reject(new Error('profile.badPicture'));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const side = Math.min(image.width, image.height);
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('profile.pictureFailed'));
    };
    image.src = url;
  });
}


/**
 * Profile settings for teachers (/profile) and students (/student/settings).
 * Same page for both roles; students also get their notification settings.
 */
export default function ProfileForm({ initialUser, variant = 'profile' }) {
  const { t, locale, setLocale } = useI18n();
  const title = variant === 'settings' ? t('profile.settingsTitle') : t('profile.title');
  const [user, setUser] = useState(initialUser);
  const [form, setForm] = useState(toForm(initialUser));
  const [saved, setSaved] = useState(toForm(initialUser));
  const [savingField, setSavingField] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  const [error, setError] = useState('');
  const [avatar, setAvatar] = useState('');

  useEffect(() => {
    const stored =
      localStorage.getItem(`flowedu_avatar_${initialUser.id}`) ??
      localStorage.getItem(`flowedu_avatar_name_${fullName(initialUser)}`) ??
      '';
    if (stored) setAvatar(stored);
  }, [initialUser.id]);

  useEffect(() => {
    if (!notice) return undefined;

    const fade = setTimeout(() => setNoticeLeaving(true), 3000);
    const clear = setTimeout(() => {
      setNotice('');
      setNoticeLeaving(false);
    }, 3400);

    return () => {
      clearTimeout(fade);
      clearTimeout(clear);
    };
  }, [notice]);

  function showNotice(message) {
    setNoticeLeaving(false);
    setNotice(message);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  }

  function isDirty(field) {
    return form[field] !== saved[field];
  }

  async function pickAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      // Saved with the profile so other people see it too; this browser keeps a copy.
      const value = await resizeImage(file);
      const updated = await patchJson('/api/auth/me', { avatarUrl: value });
      setUser((current) => ({ ...current, ...updated }));
      setAvatar(value);
      localStorage.setItem(`flowedu_avatar_${user.id}`, value);
      if (fullName(user)) {
        localStorage.setItem(`flowedu_avatar_name_${fullName(user)}`, value);
      }
      window.dispatchEvent(new Event('flowedu-avatar-changed'));
      showNotice(t('profile.avatarUpdated'));
    } catch (requestError) {
      setError(requestError.message.startsWith('profile.') ? t(requestError.message) : requestError.message);
    }
  }

  const isStudent = Number(user.role) === 1;
  // Message alerts are for the cabinets that have chats: students and teachers.
  const hasMessageAlerts = isStudent || Number(user.role) === 2;
  // Preferences change on screen at once; each save touches only its own setting.
  const [preferences, setPreferences] = useState(initialUser.preferences ?? {});
  const preferencesRef = useRef(preferences);
  const notifications = preferences.notifications ?? {};
  const [permission, setPermission] = useState('default');
  const [zoneList, setZoneList] = useState([]);

  useEffect(() => {
    setZoneList(timeZoneOptions());
  }, []);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [resetState, setResetState] = useState('');

  useEffect(() => {
    const support = notificationSupport();
    setPermission(support === 'ok' ? Notification.permission : support);
    if (support === 'ok') registerNotificationWorker();
  }, []);

  function applyPreferences(patch) {
    preferencesRef.current = mergePreferences(preferencesRef.current, patch);
    setPreferences(preferencesRef.current);
  }

  async function savePreferences(patch, message) {
    const undo = previousValues(preferencesRef.current, patch);
    applyPreferences(patch);
    setError('');
    try {
      const updated = await patchJson('/api/auth/me', { preferences: patch });
      window.dispatchEvent(new CustomEvent('flowedu-preferences-changed', { detail: { preferences: updated.preferences } }));
      showNotice(message);
    } catch (requestError) {
      applyPreferences(undo);
      setError(requestError.message);
    }
  }

  function updatePassword(field, value) {
    setPasswords((current) => ({ ...current, [field]: value }));
    setPasswordError('');
  }

  async function changePassword(event) {
    event.preventDefault();
    if (!passwords.current) {
      setPasswordError(t('profile.enterCurrent'));
      return;
    }
    if (passwords.next.length < 8) {
      setPasswordError(t('profile.tooShort'));
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordError(t('profile.mismatch'));
      return;
    }
    setSavingPassword(true);
    setPasswordError('');
    try {
      await patchJson('/api/auth/me', { password: passwords.next, currentPassword: passwords.current });
      setPasswords({ current: '', next: '', confirm: '' });
      showNotice(t('profile.passwordChanged'));
    } catch (requestError) {
      setPasswordError(requestError.message);
    } finally {
      setSavingPassword(false);
    }
  }

  // Forgot the current password: send the usual reset link to the account email.
  async function sendResetLink() {
    setResetState('sending');
    setPasswordError('');
    try {
      await postJson('/api/auth/forgot-password', { email: user.email });
      setResetState('sent');
    } catch (requestError) {
      setResetState('');
      setPasswordError(requestError.message);
    }
  }

  async function toggleBrowser(value) {
    if (value && notificationSupport() === 'ok' && Notification.permission !== 'granted') {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        setError(t('profile.notifBlocked'));
        return;
      }
    }
    savePreferences({ notifications: { browser: value } }, value ? t('profile.notifOn') : t('profile.notifOff'));
  }

  function toggleSound(value) {
    if (value) playChime();
    savePreferences({ notifications: { sound: value } }, value ? t('profile.soundOn') : t('profile.soundOff'));
  }

  async function saveField(field, label) {
    setSavingField(field);
    setError('');
    setNotice('');

    let payload;
    if (field === 'name') {
      payload = splitName(form.name);
    } else {
      payload = { [field]: emptyToNull(form[field]) };
    }

    try {
      const updated = await patchJson('/api/auth/me', payload);
      const nextSaved = { ...saved };

      if (field === 'name') {
        const value = fullName(updated);
        nextSaved.name = value;
        setForm((current) => ({ ...current, name: value }));
      } else {
        nextSaved[field] = updated[field] ?? '';
      }

      setSaved(nextSaved);
      setUser((current) => ({ ...current, ...updated }));
      showNotice(t('profile.saved', { label }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingField('');
    }
  }

  // The full list (hundreds of zones with offsets) is built in the browser
  // after mount, so server and client markup match.
  const timezoneOptions = zoneList.length
    ? timeZoneOptions(form.timezone)
    : [{ value: form.timezone, label: form.timezone }];
  const deviceZone = zoneList.length ? browserTimeZone() : '';

  const countryOptions = COUNTRIES.some((item) => item.value === form.country)
    ? COUNTRIES
    : [...COUNTRIES, { value: form.country, label: form.country }];

  const plan = planLabel(user, t);

  function renderField(field, label, options = {}) {
    const dirty = isDirty(field);
    const id = `profile-${field}`;

    return (
      <div className="col-md-6" key={field}>
        <label className="flow-label" htmlFor={id}>{label}</label>
        <div className="flow-profile-field">
          {options.select ? (
            <select
              id={id}
              className="form-select"
              value={form[field]}
              onChange={(event) => update(field, event.target.value)}
            >
              {options.options.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          ) : (
            <input
              id={id}
              className="form-control"
              type={options.type ?? 'text'}
              value={form[field]}
              onChange={(event) => update(field, event.target.value)}
              placeholder={options.placeholder ?? ''}
              autoComplete={options.autoComplete}
            />
          )}
          {dirty && (
            <button
              type="button"
              className="btn btn-primary btn-sm flow-field-save"
              disabled={savingField === field}
              onClick={() => saveField(field, label)}
            >
              <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
              {savingField === field ? t('profile.saving') : t('profile.save')}
            </button>
          )}
        </div>
        {options.help && <div className="small text-secondary mt-1">{options.help}</div>}
      </div>
    );
  }

  return (
    <div>
      <h1 className="h3 mb-4">{title}</h1>

      {notice && (
        <div className={`alert alert-success py-2 small flow-notice flow-profile-notice ${noticeLeaving ? 'leaving' : ''}`}>
          {notice}
        </div>
      )}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="flow-card p-4 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-4">
          <label className="flow-profile-avatar-editor" title={t('profile.changeAvatar')}>
            <Avatar
              userId={user.id}
              name={fullName(user) || user.displayName}
              photo={user.avatarUrl}
              className="flow-avatar-icon flow-avatar-lg"
              icon="fa-circle-user"
            />
            <span className="flow-avatar-upload">
              <i className="fa-solid fa-camera" aria-hidden="true"></i>
            </span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickAvatar} hidden />
          </label>
          <div className="flow-profile-identity">
            <h2 className="h4 mb-1">{fullName(user) || user.displayName || user.email}</h2>
            <div className="text-secondary">{user.email}</div>
          </div>
        </div>
      </div>

      <div className="flow-card p-4">
        <h2 className="h5 mb-4">{t('profile.details')}</h2>

        <div className="row g-3">
          {renderField('name', t('profile.name'), { placeholder: t('profile.namePlaceholder') })}

          <div className="col-md-6">
            <label className="flow-label" htmlFor="profile-email">{t('profile.email')}</label>
            <div className="flow-readonly-field" id="profile-email">
              <i className="fa-solid fa-lock" aria-hidden="true"></i>
              <span className="text-truncate">{user.email}</span>
            </div>
            <div className="small text-secondary mt-1">{t('profile.emailFixed')}</div>
          </div>

          {renderField('phone', t('profile.phone'), {
            type: 'tel',
            placeholder: '+49 000 000 000',
          })}

          {renderField('country', t('profile.country'), {
            select: true,
            options: countryOptions,
          })}

          {renderField('timezone', t('profile.timezone'), {
            select: true,
            options: timezoneOptions,
            help: deviceZone && deviceZone !== form.timezone ? (
              <>
                {t('profile.deviceZone', { zone: timeZoneLabel(deviceZone) })}{' '}
                <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => update('timezone', deviceZone)}>
                  {t('profile.useIt')}
                </button>
              </>
            ) : t('profile.zoneHelp'),
          })}

          <div className="col-md-6">
            <div className="flow-label">{t('profile.plan')}</div>
            <div className="flow-readonly-field">
              <i className="fa-solid fa-crown" aria-hidden="true"></i>
              <span>{plan}</span>
            </div>
          </div>
        </div>
      </div>

      <form className="flow-card p-4 mt-3" onSubmit={changePassword} noValidate>
        <h2 className="h5 mb-1">{t('profile.password')}</h2>
        <div className="small text-secondary mb-4">{t('profile.passwordIntro')}</div>
        <div className="row g-3">
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-current">{t('profile.currentPassword')}</label>
            <PasswordInput
              id="profile-password-current"
              value={passwords.current}
              onChange={(value) => updatePassword('current', value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-new">{t('profile.newPassword')}</label>
            <PasswordInput
              id="profile-password-new"
              value={passwords.next}
              onChange={(value) => updatePassword('next', value)}
              placeholder={t('profile.newPasswordPlaceholder')}
              autoComplete="new-password"
            />
          </div>
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-confirm">{t('profile.confirmPassword')}</label>
            <PasswordInput
              id="profile-password-confirm"
              value={passwords.confirm}
              onChange={(value) => updatePassword('confirm', value)}
              placeholder={t('profile.confirmPlaceholder')}
              autoComplete="new-password"
              invalid={Boolean(passwords.confirm) && passwords.confirm !== passwords.next}
            />
          </div>
        </div>
        {passwordError && <div className="text-danger small mt-3" role="alert">{passwordError}</div>}
        {resetState === 'sent' && (
          <div className="alert alert-success py-2 small mt-3 mb-0" role="status">
            {t('profile.resetSent', { email: user.email })}
          </div>
        )}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
          <button type="button" className="btn btn-link btn-sm px-0" onClick={sendResetLink} disabled={resetState === 'sending'}>
            {resetState === 'sending' ? t('profile.sending') : t('profile.forgotCurrent')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={savingPassword || !passwords.current || !passwords.next || !passwords.confirm}
          >
            {savingPassword && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
            {t('profile.changePassword')}
          </button>
        </div>
      </form>

      <SessionsCard />

      <div className="flow-card p-4 mt-3">
          <h2 className="h5 mb-4">{hasMessageAlerts ? t('profile.notificationsLang') : t('profile.language')}</h2>
          <div className="row g-3">
            {hasMessageAlerts && (<>
            <div className="col-md-6">
              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="profile-notify-browser"
                  checked={Boolean(notifications.browser) && permission === 'granted'}
                  disabled={!['default', 'granted', 'denied'].includes(permission)}
                  onChange={(event) => toggleBrowser(event.target.checked)}
                />
                <label className="form-check-label" htmlFor="profile-notify-browser">{t('profile.browserNotif')}</label>
              </div>
              <div className="small text-secondary mt-1">
                {permission === 'insecure'
                  ? t('profile.notifInsecure')
                  : permission === 'ios-install'
                  ? t('profile.notifIos')
                  : permission === 'unsupported'
                  ? t('profile.notifUnsupported')
                  : permission === 'denied'
                  ? t('profile.notifDenied')
                  : (isStudent
                    ? t('profile.notifStudent')
                    : t('profile.notifTeacher'))}
              </div>
            </div>
            <div className="col-md-6">
              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="profile-notify-sound"
                  checked={messageSoundOn(preferences)}
                  onChange={(event) => toggleSound(event.target.checked)}
                />
                <label className="form-check-label" htmlFor="profile-notify-sound">{t('profile.sound')}</label>
              </div>
              <div className="small text-secondary mt-1">{t('profile.soundHelp')}</div>
            </div>
            </>)}
            <div className="col-md-6">
              <label className="flow-label" htmlFor="profile-language">{t('profile.language')}</label>
              <select
                id="profile-language"
                className="form-select"
                value={locale}
                onChange={(event) => {
                  // Switches the interface at once and keeps the choice in the profile.
                  applyPreferences({ language: event.target.value });
                  setLocale(event.target.value);
                }}
              >
                {LOCALES.map((code) => <option key={code} value={code}>{LOCALE_NAMES[code]}</option>)}
              </select>
              <div className="small text-secondary mt-1">{t('profile.languageHelp')}</div>
            </div>
          </div>
        </div>
    </div>
  );
}
