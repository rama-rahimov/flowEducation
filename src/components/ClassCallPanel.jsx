'use client';

import LiveKitRoom from '@/components/LiveKitRoom';

export default function ClassCallPanel({ call, variant, onAnswer, onDecline, onEnd }) {
  const state = call?.state ?? 'idle';
  const isTeacher = variant === 'teacher';
  const note = call?.note;

  if (isTeacher && state === 'idle') return null;

  return (
    <div className="mb-3">
      {isTeacher && state !== 'idle' && (
        <div className="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0 small" role="status">
          <span>
            <strong>{state === 'calling' ? 'Calling…' : 'Call connected'}</strong>
            {call?.className ? ` · ${call.className}` : ''}
            {call?.callKind ? ` · ${call.callKind === 'video' ? 'Video' : 'Audio'} call` : ''}
            {note ? ` · ${note}` : ''}
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={onEnd}>
            End call
          </button>
        </div>
      )}

      {!isTeacher && state === 'calling' && (
        <div className="flow-card p-4 border-primary mb-0">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <div className="text-primary small fw-semibold">Incoming call</div>
              <div className="h5 mb-1">{call?.teacherName ?? 'Your teacher'}</div>
              <div className="text-secondary small">
                {call?.className ?? 'Class'} · Your teacher is calling you
              </div>
              {note && <div className="text-secondary small mt-1">{note}</div>}
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={onDecline}>
                Decline
              </button>
              <button type="button" className="btn btn-success" onClick={onAnswer}>
                Answer
              </button>
            </div>
          </div>
        </div>
      )}

      {!isTeacher && state === 'active' && (
        <div className="alert alert-success d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0 small" role="status">
          <span>
            Connected with {call?.teacherName ?? 'your teacher'}. The lesson has started.
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={onEnd}>
            Leave call
          </button>
        </div>
      )}

      {!isTeacher && state === 'ended' && (
        <div className="alert alert-light border mb-0 small">The call has ended.</div>
      )}

      {call?.mode === 'live' && (
        <LiveKitRoom
          enabled={state === 'active'}
          url={call.url}
          token={call.token}
        />
      )}
    </div>
  );
}
