'use client';

import { useState } from 'react';
import Avatar from '@/components/Avatar';
import { lessonTypeLabel } from '@/lib/class-utils';

export default function ConversationList({
  items,
  selectedId,
  onSelect,
  searchPlaceholder = 'Search',
  emptyText = 'Nothing here yet.',
}) {
  const [query, setQuery] = useState('');

  const visible = items.filter((item) => {
    const title = item.title ?? item.name ?? '';
    const subtitle = item.subtitle ?? [lessonTypeLabel(item), item.meta].filter(Boolean).join(' · ');
    return `${title} ${subtitle}`.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <div className="col-md-4 border-end flow-split-list">
      <div className="p-3 border-bottom">
        <input
          className="form-control"
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="flow-conversation-list">
        {visible.length === 0 ? (
          <div className="p-3 text-secondary small">{query.trim() ? 'No matches.' : emptyText}</div>
        ) : (
          visible.map((item) => {
            const title = item.title ?? item.name ?? 'Untitled';
            const subtitle =
              item.subtitle ?? [lessonTypeLabel(item), item.meta].filter(Boolean).join(' · ');
            const isActive = item.id === selectedId;
            const isDirect = item.type === 'direct';
            const directMember = (item.members ?? [])[0];
            const directName =
              typeof directMember === 'string'
                ? directMember
                : directMember?.name ?? directMember?.title;

            return (
              <button
                type="button"
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`flow-conversation-item ${isActive ? 'active' : ''}`}
                aria-pressed={isActive}
              >
                <span className="flow-conversation-avatar">
                  {item.image ? (
                    <img src={item.image} alt="" />
                  ) : isDirect && directName ? (
                    <Avatar
                      userId={directMember?.id}
                      name={directName}
                      className="flow-avatar-initials"
                    />
                  ) : isDirect ? (
                    <i className="fa-solid fa-user" aria-hidden="true"></i>
                  ) : (
                    <i className="fa-solid fa-users" aria-hidden="true"></i>
                  )}
                </span>
                <span className="flow-conversation-main">
                  <span className="flow-conversation-title d-flex align-items-center gap-2">
                    <span className="text-truncate">{title}</span>
                    {item.unreadCount > 0 && !isActive && (
                      <span className="flow-count-badge ms-auto" aria-label={`${item.unreadCount} unread`}>
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="flow-conversation-subtitle d-block">{subtitle}</span>
                  {item.lastMessage && (
                    <span className="flow-conversation-preview d-block">
                      {item.lastMessage.isOwn ? 'You: ' : ''}
                      {item.lastMessage.deleted ? 'Message deleted' : item.lastMessage.body}
                    </span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
