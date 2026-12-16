'use client';

import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent } from 'livekit-client';
import { useI18n } from '@/components/I18nProvider';

export default function LiveKitRoom({ url, token, enabled }) {
  const { t } = useI18n();
  const roomRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [participants, setParticipants] = useState([]);
  const [micOn, setMicOn] = useState(false);

  useEffect(() => {
    if (!enabled || !url || !token) return undefined;

    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const refresh = () => {
      setParticipants(Array.from(room.remoteParticipants.values()));
    };

    room.on(RoomEvent.ParticipantConnected, refresh);
    room.on(RoomEvent.ParticipantDisconnected, refresh);
    room.on(RoomEvent.Disconnected, () => setStatus('disconnected'));

    room
      .connect(url, token)
      .then(() => {
        setStatus('connected');
        refresh();
      })
      .catch(() => setStatus('error'));

    return () => {
      room.removeAllListeners();
      room.disconnect();
      roomRef.current = null;
    };
  }, [enabled, url, token]);

  if (!enabled || !url || !token) return null;

  async function toggleMic() {
    const room = roomRef.current;
    if (!room) return;

    await room.localParticipant.setMicrophoneEnabled(!micOn);
    setMicOn(!micOn);
  }

  return (
    <div className="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 small">
      <div>
        <strong>LiveKit {status}</strong>
        <div className="mt-1">
          {participants.length
            ? t('call.inRoom', { names: participants.map((item) => item.identity).join(', ') })
            : t('call.waiting')}
        </div>
      </div>
      <button type="button" className="btn btn-sm btn-outline-primary" onClick={toggleMic}>
        {micOn ? t('call.mute') : t('call.enableMic')}
      </button>
    </div>
  );
}
