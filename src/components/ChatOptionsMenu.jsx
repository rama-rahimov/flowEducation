'use client';

import { useState } from 'react';
import MessageContextMenu from '@/components/MessageContextMenu';
import { useI18n } from '@/components/I18nProvider';

/** "More" button for a chat header. For now it holds "Clear chat". */
export default function ChatOptionsMenu({ chat }) {
  const { t } = useI18n();
  const [anchor, setAnchor] = useState(null);
  if (!chat?.live) return null;

  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary flow-chat-options"
        aria-label={t('msg.chatOptions')}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        title={t('msg.chatOptions')}
        onMouseDown={(event) => { if (anchor) event.stopPropagation(); }}
        onClick={(event) => {
          if (anchor) {
            setAnchor(null);
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          setAnchor({ x: rect.right, y: rect.bottom + 6, top: rect.top, alignRight: true });
        }}
      >
        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
      </button>
      {anchor && (
        <MessageContextMenu
          anchor={anchor}
          onClose={() => setAnchor(null)}
          className="flow-chat-options-menu"
          items={[{ label: t('msg.clear'), icon: 'fa-broom', danger: true, onClick: chat.askClearChat }]}
        />
      )}
    </>
  );
}
