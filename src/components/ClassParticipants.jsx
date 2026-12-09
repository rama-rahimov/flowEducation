'use client';

import Avatar from '@/components/Avatar';

export default function ClassParticipants({ members = [], onlineMembers = [] }) {
  const normalized = members.map((member) =>
    typeof member === 'string' ? { name: member } : member,
  );

  return (
    <div className="p-3 flex-grow-1">
      <div className="text-secondary small mb-3">
        {normalized.length} participant{normalized.length === 1 ? '' : 's'}
      </div>

      {normalized.length === 0 ? (
        <div className="text-secondary small">No participants yet.</div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {normalized.map((member, index) => {
            const name = member.name ?? member.title ?? 'Student';
            const isOnline = onlineMembers.length > 0
              ? onlineMembers.includes(name)
              : index === 0;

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
                  <div className="text-secondary small">Student</div>
                </div>
                <span className={`flow-online-badge ${isOnline ? 'online' : ''}`}>
                  <span className="flow-online-dot"></span>
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
