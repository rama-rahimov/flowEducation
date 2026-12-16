'use client';

import Avatar from '@/components/Avatar';
import { useI18n } from '@/components/I18nProvider';

/**
 * onlineIds: user ids of the students who have the app open right now
 * (GET /classes/:id/presence), or null while it is not known yet: then no
 * status is shown instead of a guess.
 */
export default function ClassParticipants({ members = [], onlineIds = null }) {
  const { t } = useI18n();
  const normalized = members.map((member) =>
    typeof member === 'string' ? { name: member } : member,
  );

  return (
    <div className="p-3 flex-grow-1">
      <div className="text-secondary small mb-3">
        {t('tch.participantCount', { count: normalized.length })}
      </div>

      {normalized.length === 0 ? (
        <div className="text-secondary small">{t('tch.noParticipants')}</div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {normalized.map((member, index) => {
            const name = member.name ?? member.title ?? t('tch.student');
            const known = Array.isArray(onlineIds);
            const isOnline = known && Boolean(member.id) && onlineIds.includes(member.id);

            return (
              <div
                key={`${member.id ?? name}-${index}`}
                className="d-flex align-items-center gap-3 p-3 rounded-3 border"
              >
                <span className="flow-conversation-avatar flow-participant-avatar">
                  <Avatar
                    userId={member.id}
                    name={name}
                    className="flow-avatar-initials"
                  />
                </span>
                <div className="flex-grow-1">
                  <div className="fw-semibold">{name}</div>
                  <div className="text-secondary small">{t('tch.student')}</div>
                </div>
                {known && (
                  <span className={`flow-online-badge ${isOnline ? 'online' : ''}`}>
                    <span className="flow-online-dot"></span>
                    {isOnline ? t('tch.online') : t('tch.offline')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
