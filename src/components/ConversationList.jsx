'use client';

import { useState } from 'react';
import Avatar from '@/components/Avatar';
import { lessonTypeLabel } from '@/lib/class-utils';
import { useI18n } from '@/components/I18nProvider';

export default function ConversationList({
  items,
  selectedId,
  onSelect,
  searchPlaceholder,
  emptyText,
}) {
  const { t } = useI18n();
  searchPlaceholder = searchPlaceholder ?? t('chat.searchShort');
  emptyText = emptyText ?? t('chat.none');
  const [query, setQuery] = useState('');

  const visible = items.filter((item) => {
    const title = item.title ?? item.name ?? '';
    const subtitle = item.subtitle ?? [lessonTypeLabel(item, t), item.meta].filter(Boolean).join(' · ');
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
          <div className="p-3 text-secondary small">{query.trim() ? t('chat.noMatches') : emptyText}</div>
        ) : (
          visible.map((item) => {
            const title = item.title ?? item.name ?? t('chat.untitled');
            const subtitle =
              item.subtitle ?? [lessonTypeLabel(item, t), item.meta].filter(Boolean).join(' · ');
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
                      photo={directMember?.avatarUrl}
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
                      <span className="flow-count-badge ms-auto" aria-label={t('chat.unread', { count: item.unreadCount })}>
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="flow-conversation-subtitle d-block">{subtitle}</span>
                  {item.lastMessage && (
                    <span className="flow-conversation-preview d-block">
                      {item.lastMessage.isOwn ? t('chat.you') : ''}
                      {item.lastMessage.deleted ? t('chat.deleted') : item.lastMessage.body}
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
