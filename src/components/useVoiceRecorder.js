'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { defaultT } from '@/lib/i18n/messages';

const PREFERRED_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function extensionFor(mimeType) {
  if (mimeType.includes('mp4') || mimeType.includes('aac')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(defaultT('lp.readRecording')));
    reader.readAsDataURL(blob);
  });
}

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Voice recorder with pause / resume.
 * status: 'idle' | 'recording' | 'paused'
 */
export default function useVoiceRecorder() {
  const { t } = useI18n();
  const [status, setStatus] = useState('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const accumulatedRef = useRef(0);
  const segmentStartRef = useRef(0);
  const tickRef = useRef(null);

  const currentElapsed = useCallback(() => {
    const running = recorderRef.current?.state === 'recording' && segmentStartRef.current
      ? Date.now() - segmentStartRef.current
      : 0;
    return accumulatedRef.current + running;
  }, []);

  const stopTicker = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const startTicker = useCallback(() => {
    stopTicker();
    tickRef.current = setInterval(() => setElapsed(currentElapsed()), 200);
  }, [currentElapsed, stopTicker]);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const reset = useCallback(() => {
    stopTicker();
    releaseStream();
    recorderRef.current = null;
    chunksRef.current = [];
    accumulatedRef.current = 0;
    segmentStartRef.current = 0;
    setElapsed(0);
    setStatus('idle');
  }, [releaseStream, stopTicker]);

  useEffect(() => () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.stop();
    }
    stopTicker();
    releaseStream();
  }, [releaseStream, stopTicker]);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    setError('');

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t('lp.noRecording'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      streamRef.current = stream;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorderRef.current = recorder;
      accumulatedRef.current = 0;
      segmentStartRef.current = Date.now();
      recorder.start(250);
      setElapsed(0);
      setStatus('recording');
      startTicker();
    } catch (requestError) {
      releaseStream();
      recorderRef.current = null;
      setError(
        requestError?.name === 'NotAllowedError'
          ? t('msg.allowMic')
          : t('msg.micUnavailable'),
      );
    }
  }, [releaseStream, startTicker]);

  const pause = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    accumulatedRef.current += Date.now() - segmentStartRef.current;
    segmentStartRef.current = 0;
    recorder.pause();
    stopTicker();
    setElapsed(accumulatedRef.current);
    setStatus('paused');
  }, [stopTicker]);

  const resume = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'paused') return;
    segmentStartRef.current = Date.now();
    recorder.resume();
    setStatus('recording');
    startTicker();
  }, [startTicker]);

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.stop();
    }
    reset();
  }, [reset]);

  /** Stops recording and resolves with a chat attachment, or null if nothing was recorded. */
  const finish = useCallback(() => new Promise((resolve, reject) => {
    const recorder = recorderRef.current;
    if (!recorder) {
      resolve(null);
      return;
    }

    const duration = currentElapsed();
    stopTicker();

    recorder.onstop = async () => {
      const type = (recorder.mimeType || chunksRef.current[0]?.type || 'audio/webm');
      const blob = new Blob(chunksRef.current, { type });
      reset();
      if (blob.size === 0) {
        resolve(null);
        return;
      }
      try {
        const dataUrl = await blobToDataUrl(blob);
        const baseType = type.split(';')[0];
        resolve({
          kind: 'audio',
          name: `voice-${Date.now()}.${extensionFor(baseType)}`,
          mimeType: baseType,
          durationMs: duration,
          dataUrl,
        });
      } catch (readError) {
        reject(readError);
      }
    };

    if (recorder.state === 'inactive') recorder.onstop();
    else recorder.stop();
  }), [currentElapsed, reset, stopTicker]);

  return {
    status,
    isActive: status !== 'idle',
    elapsed,
    error,
    clearError: () => setError(''),
    start,
    pause,
    resume,
    cancel,
    finish,
  };
}
