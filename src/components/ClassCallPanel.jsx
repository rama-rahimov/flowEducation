'use client';

import LiveKitRoom from '@/components/LiveKitRoom';
import { useI18n } from '@/components/I18nProvider';

export default function ClassCallPanel({ call, variant, onAnswer, onDecline, onEnd }) {
  const { t } = useI18n();
  const state = call?.state ?? 'idle';
  const isTeacher = variant === 'teacher';
  const note = call?.note;

  if (isTeacher && state === 'idle') return null;

  return (
    <div className="mb-3">
      {isTeacher && state !== 'idle' && (
        <div className="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0 small" role="status">
          <span>
            <strong>{state === 'calling' ? t('call.calling') : t('call.connected')}</strong>
            {call?.className ? ` · ${call.className}` : ''}
            {call?.callKind ? ` · ${call.callKind === 'video' ? t('call.video') : t('call.audio')}` : ''}
            {note ? ` · ${note}` : ''}
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={onEnd}>
            {t('call.end')}
          </button>
        </div>
      )}

      {!isTeacher && state === 'calling' && (
        <div className="flow-card p-4 border-primary mb-0">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <div className="text-primary small fw-semibold">{t('call.incoming')}</div>
              <div className="h5 mb-1">{call?.teacherName ?? t('call.yourTeacher')}</div>
              <div className="text-secondary small">
                {call?.className ?? t('st.class')} · {t('call.teacherCalling')}
              </div>
              {note && <div className="text-secondary small mt-1">{note}</div>}
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={onDecline}>
                {t('call.decline')}
              </button>
              <button type="button" className="btn btn-success" onClick={onAnswer}>
                {t('call.answer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {!isTeacher && state === 'active' && (
        <div className="alert alert-success d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0 small" role="status">
          <span>
            {t('call.connectedWith', { name: call?.teacherName ?? t('call.yourTeacherLower') })}
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={onEnd}>
            {t('call.leave')}
          </button>
        </div>
      )}

      {!isTeacher && state === 'ended' && (
        <div className="alert alert-light border mb-0 small">{t('call.ended')}</div>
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
