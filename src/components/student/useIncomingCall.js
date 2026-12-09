'use client';

import { useEffect, useState } from 'react';
import { apiRequest, postJson } from '@/lib/client-api';

/** Incoming class call for a student (same polling as the classes page had). */
export default function useIncomingCall() {
  const [call, setCall] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const incoming = await apiRequest('/api/calls/incoming');
        if (!active) return;
        setCall((current) => (current?.state === 'active' && incoming.state === 'calling' ? current : incoming));
      } catch {
        // Keep the previous call state if polling fails.
      }
    }
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function answer() {
    if (!call?.id) return;
    try {
      setCall(await postJson(`/api/calls/${call.id}/answer`));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function decline() {
    if (!call?.id) return;
    try {
      await postJson(`/api/calls/${call.id}/decline`);
      setCall({ ...call, state: 'ended' });
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function end() {
    if (!call?.id) {
      setCall(null);
      return;
    }
    try {
      await postJson(`/api/calls/${call.id}/end`);
      setCall(null);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return { call, error, answer, decline, end };
}
