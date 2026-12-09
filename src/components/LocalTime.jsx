'use client';

import { useEffect, useState } from 'react';

export default function LocalTime() {
  const [local, setLocal] = useState(null);

  useEffect(() => {
    function update() {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const now = new Date();
      const time = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: zone,
      }).format(now);
      const offsetName = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        timeZoneName: 'shortOffset',
      })
        .formatToParts(now)
        .find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';

      setLocal({
        zone,
        time,
        offset: offsetName.replace('GMT', 'UTC'),
      });
    }

    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!local) {
    return <span className="text-secondary small">Local time · loading…</span>;
  }

  const city = local.zone.split('/').pop().replace(/_/g, ' ');

  return (
    <span className="text-secondary small" title={local.zone}>
      Local time · {city} ({local.offset}), {local.time}
    </span>
  );
}
