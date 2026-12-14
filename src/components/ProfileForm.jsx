'use client';

import { useEffect, useRef, useState } from 'react';
import { messageSoundOn, playChime } from '@/lib/chime';
import { patchJson } from '@/lib/client-api';
import { COUNTRIES } from '@/lib/countries';
import { TIMEZONES } from '@/lib/timezones';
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
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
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
      reject(new Error('Choose a PNG, JPEG or WebP picture.'));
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
      reject(new Error('This picture could not be opened.'));
    };
    image.src = url;
  });
}

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ru', label: 'Русский' },
];

/**
 * Profile settings for teachers (/profile) and students (/student/settings).
 * Same page for both roles; students also get their notification settings.
 */
export default function ProfileForm({ initialUser, title = 'Profile' }) {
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
      showNotice('Avatar updated.');
    } catch (requestError) {
      setError(requestError.message);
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
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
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
      setPasswordError('Enter your current password.');
      return;
    }
    if (passwords.next.length < 8) {
      setPasswordError('The new password needs at least 8 characters.');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    setSavingPassword(true);
    setPasswordError('');
    try {
      await patchJson('/api/auth/me', { password: passwords.next, currentPassword: passwords.current });
      setPasswords({ current: '', next: '', confirm: '' });
      showNotice('Password changed. Other devices were signed out.');
    } catch (requestError) {
      setPasswordError(requestError.message);
    } finally {
      setSavingPassword(false);
    }
  }

  async function toggleBrowser(value) {
    if (value && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        setError('The browser blocked notifications. Allow them for this site in the browser settings.');
        return;
      }
    }
    savePreferences({ notifications: { browser: value } }, value ? 'Browser notifications on.' : 'Browser notifications off.');
  }

  function toggleSound(value) {
    if (value) playChime();
    savePreferences({ notifications: { sound: value } }, value ? 'Sound on.' : 'Sound off.');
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
      showNotice(`${label} saved.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingField('');
    }
  }

  const timezoneOptions = TIMEZONES.some((item) => item.value === form.timezone)
    ? TIMEZONES
    : [...TIMEZONES, { value: form.timezone, label: form.timezone }];

  const countryOptions = COUNTRIES.some((item) => item.value === form.country)
    ? COUNTRIES
    : [...COUNTRIES, { value: form.country, label: form.country }];

  const plan = planLabel(user);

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
              {savingField === field ? 'Saving' : 'Save'}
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
          <label className="flow-profile-avatar-editor" title="Change avatar">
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
        <h2 className="h5 mb-4">Personal details</h2>

        <div className="row g-3">
          {renderField('name', 'Name', { placeholder: 'Your name' })}

          <div className="col-md-6">
            <label className="flow-label" htmlFor="profile-email">Email</label>
            <div className="flow-readonly-field" id="profile-email">
              <i className="fa-solid fa-lock" aria-hidden="true"></i>
              <span className="text-truncate">{user.email}</span>
            </div>
            <div className="small text-secondary mt-1">Email cannot be changed.</div>
          </div>

          {renderField('phone', 'Phone number', {
            type: 'tel',
            placeholder: '+49 000 000 000',
          })}

          {renderField('country', 'Country', {
            select: true,
            options: countryOptions,
          })}

          {renderField('timezone', 'Timezone', {
            select: true,
            options: timezoneOptions,
          })}

          <div className="col-md-6">
            <div className="flow-label">Plan</div>
            <div className="flow-readonly-field">
              <i className="fa-solid fa-crown" aria-hidden="true"></i>
              <span>{plan}</span>
            </div>
          </div>
        </div>
      </div>

      <form className="flow-card p-4 mt-3" onSubmit={changePassword} noValidate>
        <h2 className="h5 mb-1">Password</h2>
        <div className="small text-secondary mb-4">Enter your current password to set a new one.</div>
        <div className="row g-3">
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-current">Current password</label>
            <PasswordInput
              id="profile-password-current"
              value={passwords.current}
              onChange={(value) => updatePassword('current', value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-new">New password</label>
            <PasswordInput
              id="profile-password-new"
              value={passwords.next}
              onChange={(value) => updatePassword('next', value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
          </div>
          <div className="col-md-4">
            <label className="flow-label" htmlFor="profile-password-confirm">Confirm password</label>
            <PasswordInput
              id="profile-password-confirm"
              value={passwords.confirm}
              onChange={(value) => updatePassword('confirm', value)}
              placeholder="Repeat the new password"
              autoComplete="new-password"
              invalid={Boolean(passwords.confirm) && passwords.confirm !== passwords.next}
            />
          </div>
        </div>
        {passwordError && <div className="text-danger small mt-3" role="alert">{passwordError}</div>}
        <div className="d-flex justify-content-end mt-3">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={savingPassword || !passwords.current || !passwords.next || !passwords.confirm}
          >
            {savingPassword && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
            Change password
          </button>
        </div>
      </form>

      <SessionsCard />

      {hasMessageAlerts && (
        <div className="flow-card p-4 mt-3">
          <h2 className="h5 mb-4">{isStudent ? 'Notifications and language' : 'Notifications'}</h2>
          <div className="row g-3">
            <div className="col-md-6">
              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="profile-notify-browser"
                  checked={Boolean(notifications.browser) && permission === 'granted'}
                  disabled={permission === 'unsupported'}
                  onChange={(event) => toggleBrowser(event.target.checked)}
                />
                <label className="form-check-label" htmlFor="profile-notify-browser">Browser notifications</label>
              </div>
              <div className="small text-secondary mt-1">
                {permission === 'unsupported'
                  ? 'This browser does not support notifications.'
                  : (isStudent
                    ? 'New messages from your teachers and classes when FlowEdu is in the background.'
                    : 'New messages from your students and classes when FlowEdu is in the background.')}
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
                <label className="form-check-label" htmlFor="profile-notify-sound">Sound for new messages</label>
              </div>
              <div className="small text-secondary mt-1">Plays unless that chat is already open in front of you.</div>
            </div>
            {isStudent && (
            <div className="col-md-6">
              <label className="flow-label" htmlFor="profile-language">Interface language</label>
              <select
                id="profile-language"
                className="form-select"
                value={preferences.language ?? 'en'}
                onChange={(event) => savePreferences({ language: event.target.value }, 'Language saved.')}
              >
                {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <div className="small text-secondary mt-1">The interface is in English for now; your choice is saved for when other languages arrive.</div>
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
