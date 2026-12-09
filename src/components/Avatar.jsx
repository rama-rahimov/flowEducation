'use client';

import { useEffect, useState } from 'react';

function initialsFor(name) {
  return String(name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export default function Avatar({ userId, name, photo: savedPhoto, className = '', icon = 'fa-circle-user' }) {
  const [photo, setPhoto] = useState('');

  useEffect(() => {
    function read() {
      const byId = userId ? localStorage.getItem(`flowedu_avatar_${userId}`) : '';
      const byName = name ? localStorage.getItem(`flowedu_avatar_name_${name}`) : '';
      setPhoto(byId || savedPhoto || byName || '');
    }

    read();
    window.addEventListener('flowedu-avatar-changed', read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener('flowedu-avatar-changed', read);
      window.removeEventListener('storage', read);
    };
  }, [userId, name, savedPhoto]);

  if (photo) {
    return <img src={photo} alt="" className={`flow-avatar-photo ${className}`} />;
  }

  const initials = initialsFor(name);
  if (initials) {
    return (
      <span className={`flow-avatar-initials ${className}`} aria-hidden="true">
        {initials}
      </span>
    );
  }

  return <i className={`fa-solid ${icon} ${className}`} aria-hidden="true"></i>;
}
