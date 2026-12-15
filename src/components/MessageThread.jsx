'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import useVoiceRecorder, { formatDuration } from '@/components/useVoiceRecorder';
import MessageContextMenu from '@/components/MessageContextMenu';
import MessageReadInfo from '@/components/MessageReadInfo';
import ChatConfirmDialog from '@/components/ChatConfirmDialog';

const EMOJI_GROUPS = [
  {
    label: 'Smileys & people',
    icon: 'fa-face-smile',
    items: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
      '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
      '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸',
      '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣',
      '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬',
      '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗',
      '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯',
      '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐',
      '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤠', '😈', '👿',
      '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '🤖', '🎃',
      '👶', '🧒', '👦', '👧', '🧑', '👱', '👨', '👩', '🧓', '👴',
      '👵', '👮', '👷', '🤴', '👸', '👳', '🧕', '🤵', '👰', '🤰',
      '🤱', '👲', '🙍', '🙎', '🙅', '🙆', '💁', '🙋', '🙇', '🤦',
      '🤷', '🙌', '👏', '👋', '🤚', '🖐', '✋', '🖖', '👌', '🤌',
      '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇',
      '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '🤝', '🙏', '💪',
      '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃', '🧠', '🫀', '🫁',
      '👀', '👁️', '👅', '👄', '💋', '💘', '💝', '💖', '💗', '💓',
      '💞', '💕', '💟', '❣️', '💔', '❤️', '🧡', '💛', '💚', '💙',
      '💜', '🤎', '🖤', '🤍', '💯', '💢', '💥', '💫', '💦', '💨',
      '🕳️', '💣', '💬', '👁️‍🗨️', '🗨️', '🗯️', '💭', '💤',
    ],
  },
  {
    label: 'Animals & nature',
    icon: 'fa-paw',
    items: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
      '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧',
      '🐦', '🐤', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄',
      '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🦟', '🦗', '🕷️', '🦂',
      '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑', '🦐', '🦀', '🐡',
      '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓',
      '🦍', '🦣', '🐘', '🦒', '🦌', '🦬', '🐪', '🐫', '🦙', '🦘',
      '🐕', '🐈', '🐀', '🐇', '🦔', '🦦', '🦥', '🐿️', '🌱', '🌿',
      '🍀', '🍁', '🍂', '🍃', '🌸', '🌺', '🌻', '🌼', '🌷', '🌹',
      '💐', '🌵', '🌲', '🌳', '🌴', '🌾', '🌞', '🌝', '🌛', '🌜',
      '🌚', '🌕', '🌖', '🌗', '🌘', '🌑', '🌒', '🌓', '🌔', '🌙',
      '⭐', '🌟', '✨', '⚡', '☄️', '🔥', '🌈', '☀️', '🌤️', '⛅',
    ],
  },
  {
    label: 'Food & drink',
    icon: 'fa-utensils',
    items: [
      '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈',
      '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦',
      '🥬', '🥒', '🌶️', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐',
      '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🥞', '🧇', '🥓',
      '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🥙', '🧆', '🥗',
      '🥘', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🍤', '🍙',
      '🍚', '🍘', '🍥', '🥠', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦',
      '🥧', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪',
      '☕', '🍵', '🧃', '🥤', '🍺', '🍻', '🥂', '🍷', '🥃', '🍸',
      '🍹', '🍾', '🧊', '🥄', '🍴', '🥢', '🍽️',
    ],
  },
  {
    label: 'Activities & travel',
    icon: 'fa-plane',
    items: [
      '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱',
      '🏓', '🏸', '🥅', '🏒', '🏑', '🥍', '🏏', '🥊', '🥋', '⛳',
      '🏹', '🎣', '🤿', '🥽', '🥼', '🦺', '🎽', '🛹', '🛷', '⛸️',
      '🥌', '🎿', '⛷️', '🏂', '🏋️', '🤼', '🤸', '⛹️', '🤺', '🤾',
      '🏌️', '🏇', '🧘', '🏄', '🏊', '🤽', '🚣', '🧗', '🚵', '🚴',
      '🎯', '🎮', '🕹️', '🎲', '🧩', '🎭', '🎨', '🎬', '🎤', '🎧',
      '🎼', '🎵', '🎶', '🥁', '🎷', '🎺', '🎸', '🎻', '🎹', '🎉',
      '🎊', '🎈', '🎁', '🎏', '🎐', '🎀', '🎖️', '🏆', '🥇', '🥈',
      '🥉', '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒',
      '🚐', '🚚', '🚛', '🚜', '🛴', '🚲', '🛵', '🏍️', '✈️', '🚀',
      '🛸', '🚁', '🛶', '⛵', '🚤', '🛳️', '⛴️', '🚢', '🗺️', '🗿',
      '🗼', '🗽', '🏰', '🏯', '🏟️', '🎡', '🎢', '🎠', '⛲', '⛺',
      '🏖️', '🏝️', '🌋', '🗻', '🏔️', '⛰️',
    ],
  },
  {
    label: 'Objects',
    icon: 'fa-lightbulb',
    items: [
      '⌚', '📱', '📲', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '🕹️',
      '💽', '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥', '📽️',
      '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️', '🎚️', '🎛️',
      '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋', '🔌', '💡',
      '🔦', '🕯️', '🧯', '🛢️', '💸', '💵', '💴', '💶', '💷', '🪙',
      '💰', '💳', '🧾', '💎', '⚖️', '🔧', '🔨', '⚒️', '🛠️', '⛏️',
      '🔩', '⚙️', '🧰', '🧲', '🔫', '💣', '🔪', '🗡️', '⚔️', '🛡️',
      '🚬', '⚰️', '⚱️', '🏺', '🔮', '📿', '🧿', '💈', '⚗️', '🔭',
      '🔬', '🕳️', '💊', '💉', '🩸', '🚪', '🛏️', '🪑', '🚽', '🚿',
      '🛁', '🪒', '🧴', '🧷', '🧹', '🧺', '🧻', '🧼', '🧽', '🪣',
      '📚', '📖', '📕', '📗', '📘', '📙', '📝', '✏️', '🖊️', '🖋️',
      '🖌️', '🖍️', '📌', '📍', '📎', '🖇️', '📏', '📐', '✂️', '🗂️',
      '📁', '📂', '🗃️', '🗄️', '🗑️', '🔒', '🔓', '🔑', '🗝️', '📦',
      '📧', '📨', '📩', '📤', '📥', '📫', '📪', '📬', '📭', '📮',
    ],
  },
  {
    label: 'Flags',
    icon: 'fa-flag',
    items: [
      '🏳️', '🏴', '🏁', '🚩', '🏳️‍🌈', '🏳️‍⚧️', '🇷🇺', '🇺🇦', '🇧🇾', '🇰🇿',
      '🇦🇿', '🇦🇲', '🇬🇪', '🇹🇷', '🇮🇷', '🇮🇶', '🇸🇦', '🇦🇪', '🇪🇬', '🇲🇦',
      '🇩🇪', '🇫🇷', '🇬🇧', '🇮🇹', '🇪🇸', '🇵🇹', '🇳🇱', '🇧🇪', '🇨🇭', '🇦🇹',
      '🇵🇱', '🇨🇿', '🇸🇰', '🇭🇺', '🇷🇴', '🇧🇬', '🇬🇷', '🇸🇪', '🇳🇴', '🇫🇮',
      '🇩🇰', '🇮🇸', '🇮🇪', '🇺🇸', '🇨🇦', '🇲🇽', '🇧🇷', '🇦🇷', '🇨🇱', '🇨🇴',
      '🇵🇪', '🇯🇵', '🇰🇷', '🇨🇳', '🇮🇳', '🇵🇰', '🇧🇩', '🇹🇭', '🇻🇳', '🇮🇩',
      '🇲🇾', '🇸🇬', '🇵🇭', '🇦🇺', '🇳🇿', '🇿🇦', '🇳🇬', '🇰🇪', '🇦🇪', '🇮🇱',
    ],
  },
  {
    label: 'Symbols',
    icon: 'fa-star',
    items: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔',
      '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '💯',
      '✅', '☑️', '✔️', '❌', '❎', '➕', '➖', '➗', '✖️', '💰',
      '💱', '💲', '⚠️', '🚫', '⛔', '📛', '🔰', '⭕', '🔴', '🟠',
      '🟡', '🟢', '🔵', '🟣', '🟤', '⚫', '⚪', '🔶', '🔷', '🔸',
      '🔹', '🔺', '🔻', '💠', '🔘', '🔳', '🔲', '🏁', '🚩', '🎌',
      '🏴', '🏳️', '🏳️‍🌈', '✨', '⭐', '🌟', '⚡', '🔥', '🌈', '☀️',
      '☁️', '☂️', '☃️', '❄️', '☄️', '💥', '💫', '💦', '💨', '🌊',
      '🎵', '🎶', '♪', '♫', '∞', '€', '£', '¥', '¢', '₽',
      '©', '®', '™', 'ℹ️', '㊗️', '㊙️', '🈺', '🈶', '🈚', '🈯',
    ],
  },
];

function attachmentIcon(kind, mimeType = '') {
  if (kind === 'audio' || mimeType.startsWith('audio/')) return 'fa-microphone';
  if (mimeType.startsWith('image/')) return 'fa-image';
  return 'fa-paperclip';
}

function VoiceAudio({ src, durationMs }) {
  const ref = useRef(null);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return undefined;
    // Browsers record WebM without a duration header, so the player shows
    // "Infinity" and cannot seek. Seeking to the end once forces the browser
    // to compute the real duration.
    function fixDuration() {
      if (audio.duration !== Infinity && !Number.isNaN(audio.duration)) return;
      const restore = () => {
        audio.removeEventListener('timeupdate', restore);
        audio.currentTime = 0;
      };
      audio.addEventListener('timeupdate', restore);
      audio.currentTime = 1e101;
    }
    audio.addEventListener('loadedmetadata', fixDuration);
    return () => audio.removeEventListener('loadedmetadata', fixDuration);
  }, [src]);

  return (
    <div className="flow-chat-voice">
      <audio ref={ref} controls preload="metadata" src={src} className="flow-chat-audio" />
      {durationMs > 0 && <span className="flow-chat-voice-duration">{formatDuration(durationMs)}</span>}
    </div>
  );
}

const LONG_PRESS_MS = 500;

/** HH:MM on this device's clock (24h, like the rest of the chat). */
function clockTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function quotePreview(quote) {
  if (!quote) return '';
  if (quote.deleted) return 'Message deleted';
  if (quote.body) return quote.body;
  if (quote.attachmentKind === 'audio') return 'Voice message';
  if (quote.attachmentKind === 'image') return 'Photo';
  if (quote.attachmentKind === 'file') return 'File';
  return 'Message';
}

function quoteIcon(quote) {
  if (!quote || quote.deleted || quote.body) return null;
  if (quote.attachmentKind === 'audio') return 'fa-microphone';
  if (quote.attachmentKind === 'image') return 'fa-image';
  if (quote.attachmentKind === 'file') return 'fa-paperclip';
  return null;
}

/** What a message looks like as a quote ("Reply" bar and the quote in a reply). */
function toQuote(message) {
  const first = (message.attachments ?? [])[0];
  let attachmentKind = null;
  if (first) {
    if (first.kind === 'audio' || first.mimeType?.startsWith('audio/')) attachmentKind = 'audio';
    else if (first.mimeType?.startsWith('image/')) attachmentKind = 'image';
    else attachmentKind = 'file';
  }
  return {
    id: message.id,
    senderId: message.senderId ?? null,
    senderName: message.isOwn ? 'You' : message.senderName,
    body: message.body ?? '',
    attachmentKind,
    deleted: Boolean(message.deleted),
  };
}

function statusInfo(message, kind) {
  switch (message.status) {
    case 'sending':
      return { icon: 'fa-regular fa-clock', label: 'Sending' };
    case 'failed':
      return { icon: 'fa-solid fa-circle-exclamation', label: 'Not sent', className: 'is-failed' };
    case 'read':
      return { icon: 'fa-solid fa-check-double', label: kind === 'group' ? 'Read by everyone' : 'Read', className: 'is-read' };
    case 'sent':
      return {
        icon: 'fa-solid fa-check',
        label: kind === 'group' && message.readCount > 0
          ? `Read by ${message.readCount} of ${message.recipientCount}`
          : 'Sent',
      };
    default:
      return null;
  }
}

function isLocalMessage(message) {
  return message.status === 'sending' || message.status === 'failed';
}

function MessageStatus({ message, kind }) {
  const info = statusInfo(message, kind);
  if (!info) return null;
  return (
    <span className={`flow-chat-status ${info.className ?? ''}`} title={info.label} aria-label={info.label} role="img">
      <i className={info.icon} aria-hidden="true"></i>
    </span>
  );
}

export default function MessageThread({
  messages,
  draft,
  onDraftChange,
  onSend,
  placeholder = 'Write a message',
  emptyLabel = 'No messages yet. Start the conversation.',
  pendingAttachments = [],
  onAttachFiles,
  onRemoveAttachment,
  onSendVoice,
  allowAudio = true,
  reserveCornerSpace = false,
  chat,
}) {
  const kind = chat?.kind ?? 'direct';
  const listRef = useRef(null);
  const nearBottomRef = useRef(true);
  const edgesRef = useRef({ firstId: null, lastId: null });
  const [menu, setMenu] = useState(null);
  const [readInfoFor, setReadInfoFor] = useState(null);
  const longPressRef = useRef(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const markSeen = chat?.markSeen;
  // Edit window: the server says how long each own message stays editable;
  // remember the deadline on this device's clock.
  const editDeadlinesRef = useRef(new Map());
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionError, setActionError] = useState('');
  const inputRef = useRef(null);
  const replyTo = chat?.replyTo ?? null;
  const setReplyTo = chat?.setReplyTo;
  const highlightTimerRef = useRef(null);
  const [highlightId, setHighlightId] = useState(null);

  messages.forEach((message) => {
    if (typeof message.editableForMs !== 'number') return;
    const known = editDeadlinesRef.current.get(message.id);
    if (!known || known.ms !== message.editableForMs) {
      editDeadlinesRef.current.set(message.id, { ms: message.editableForMs, until: Date.now() + message.editableForMs });
    }
  });

  function canEdit(message) {
    if (!chat?.live || !message.isOwn || message.deleted || isLocalMessage(message)) return false;
    if (!message.body && !(message.attachments ?? []).length) return false;
    const deadline = editDeadlinesRef.current.get(message.id);
    return Boolean(deadline && deadline.until > Date.now());
  }

  // Leave edit mode if the message disappears (deleted, hidden, chat cleared).
  useEffect(() => {
    if (editing && !messages.some((message) => message.id === editing.id && !message.deleted)) {
      setEditing(null);
      setEditText('');
    }
  }, [messages, editing]);

  function startEdit(message) {
    setReplyTo?.(null);
    setEditing(message);
    setEditText(message.body ?? '');
    setActionError('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function startReply(message) {
    setEditing(null);
    setEditText('');
    setActionError('');
    setReplyTo?.(toQuote(message));
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  /** Scrolls to the quoted message and makes it blink briefly. */
  function jumpTo(messageId) {
    const list = listRef.current;
    const target = list?.querySelector(`[data-message-id="${messageId}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(messageId);
    window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightId(null), 1600);
  }

  useEffect(() => () => window.clearTimeout(highlightTimerRef.current), []);

  // Drop the reply if the quoted message disappears from this chat.
  useEffect(() => {
    if (replyTo && !messages.some((message) => message.id === replyTo.id && !message.deleted)) {
      setReplyTo?.(null);
    }
  }, [messages, replyTo, setReplyTo]);

  function cancelEdit() {
    setEditing(null);
    setEditText('');
    setActionError('');
  }

  async function submitEdit() {
    if (!editing || savingEdit) return;
    const text = editText.trim();
    if (text === (editing.body ?? '').trim()) {
      cancelEdit();
      return;
    }
    setSavingEdit(true);
    setActionError('');
    try {
      await chat.edit(editing, text);
      cancelEdit();
    } catch (error) {
      setActionError(error.message || 'Could not save the change.');
    } finally {
      setSavingEdit(false);
    }
  }

  function runAction(action) {
    setActionError('');
    Promise.resolve()
      .then(action)
      .catch((error) => setActionError(error.message || 'Something went wrong. Try again.'));
  }
  const [showEmoji, setShowEmoji] = useState(false);
  const [emojiGroup, setEmojiGroup] = useState(0);
  const [emojiSearch, setEmojiSearch] = useState('');
  const fileRef = useRef(null);
  const canSend = editing
    ? Boolean(editText.trim()) || (editing.attachments ?? []).length > 0
    : Boolean(draft.trim()) || pendingAttachments.length > 0;
  const voice = useVoiceRecorder();
  const [sendingVoice, setSendingVoice] = useState(false);
  const [frozenElapsed, setFrozenElapsed] = useState(0);
  const showAudio = allowAudio && typeof onSendVoice === 'function' && !draft.trim() && !editing;
  const voiceMode = voice.isActive || sendingVoice;
  const selectedEmojis = useMemo(() => {
    const query = emojiSearch.trim().toLowerCase();
    if (!query) return EMOJI_GROUPS[emojiGroup].items;
    const matches = new Map();
    EMOJI_GROUPS.forEach((group) => {
      group.items.forEach((emoji) => {
        if (group.label.toLowerCase().includes(query) || emoji.toLowerCase().includes(query)) {
          matches.set(emoji, (matches.get(emoji) ?? 0) + 1);
        }
      });
    });
    return Array.from(matches.keys());
  }, [emojiGroup, emojiSearch]);

  useEffect(() => {
    function close(event) {
      if (!event.target.closest?.('.flow-emoji-wrap')) setShowEmoji(false);
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Keep the newest message in view: when a chat opens, and when a new message
  // arrives while the reader is already at the bottom (or sent it themselves).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const firstId = messages[0]?.id ?? null;
    const last = messages[messages.length - 1];
    const lastId = last?.id ?? null;
    const previous = edgesRef.current;
    const opened = firstId !== previous.firstId && !messages.some((message) => message.id === previous.firstId);
    const grew = lastId !== previous.lastId;
    if (opened || (grew && (nearBottomRef.current || last?.isOwn))) {
      list.scrollTop = list.scrollHeight;
      nearBottomRef.current = true;
    }
    edgesRef.current = { firstId, lastId };
  }, [messages]);

  // Read receipts: report the newest message from someone else that is really
  // on screen (chat open, tab visible, bubble scrolled into view).
  useEffect(() => {
    const list = listRef.current;
    if (!markSeen || !list || typeof IntersectionObserver === 'undefined') return undefined;
    const visible = new Set();
    const byId = new Map(messages.map((message, index) => [message.id, { message, index }]));

    function report() {
      if (document.visibilityState !== 'visible') return;
      let newest = null;
      visible.forEach((id) => {
        const entry = byId.get(id);
        if (entry && (!newest || entry.index > newest.index)) newest = entry;
      });
      if (newest) markSeen(newest.message);
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const id = entry.target.getAttribute('data-seen-id');
        const shown = entry.isIntersecting
          && (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= 120);
        if (shown) visible.add(id);
        else visible.delete(id);
      });
      report();
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });

    list.querySelectorAll('[data-seen-id]').forEach((element) => observer.observe(element));
    document.addEventListener('visibilitychange', report);
    window.addEventListener('focus', report);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', report);
      window.removeEventListener('focus', report);
    };
  }, [messages, markSeen]);

  function messageActions(message) {
    const items = [];
    const isLocal = isLocalMessage(message);
    if (message.status === 'failed' && chat) {
      items.push({ label: 'Try again', icon: 'fa-rotate-right', onClick: () => runAction(() => chat.retry(message)) });
      items.push({ label: 'Remove', icon: 'fa-xmark', danger: true, onClick: () => chat.discard(message.id) });
      return items;
    }
    if (isLocal) return items;

    // Quick actions, shown in one horizontal row: Copy, Reply, Edit, Info, Delete.
    if (message.deleted) {
      if (chat?.live) {
        items.push({ label: 'Delete', icon: 'fa-trash-can', danger: true, onClick: () => chat.askDelete(message) });
      }
      return items;
    }

    if (message.body && typeof navigator !== 'undefined' && navigator.clipboard) {
      items.push({ label: 'Copy', icon: 'fa-copy', hint: 'Copy text', onClick: () => runAction(() => navigator.clipboard.writeText(message.body)) });
    }
    if (chat?.live && setReplyTo) {
      items.push({ label: 'Reply', icon: 'fa-reply', onClick: () => startReply(message) });
    }
    if (canEdit(message)) {
      items.push({ label: 'Edit', icon: 'fa-pen', hint: 'Edit (within 5 minutes of sending)', onClick: () => startEdit(message) });
    }
    if (message.isOwn && kind === 'group' && chat?.live) {
      items.push({ label: 'Info', icon: 'fa-circle-info', hint: 'Message info', onClick: () => setReadInfoFor(message) });
    }
    if (chat?.live) {
      items.push({ label: 'Delete', icon: 'fa-trash-can', danger: true, onClick: () => chat.askDelete(message) });
    }
    return items;
  }

  function openMenu(message, anchor) {
    const items = messageActions(message);
    const variant = isLocalMessage(message) ? 'list' : 'row';
    if (items.length) setMenu({ message, items, anchor, variant });
  }

  function bubbleHandlers(message) {
    return {
      onContextMenu: (event) => {
        if (!messageActions(message).length) return;
        event.preventDefault();
        openMenu(message, { x: event.clientX, y: event.clientY });
      },
      onTouchStart: (event) => {
        const touch = event.touches[0];
        if (!touch) return;
        const start = { x: touch.clientX, y: touch.clientY };
        window.clearTimeout(longPressRef.current?.timer);
        const press = { start, fired: false };
        press.timer = window.setTimeout(() => {
          press.fired = true;
          openMenu(message, start);
        }, LONG_PRESS_MS);
        longPressRef.current = press;
      },
      onTouchMove: (event) => {
        const press = longPressRef.current;
        const touch = event.touches[0];
        if (press && touch && Math.hypot(touch.clientX - press.start.x, touch.clientY - press.start.y) > 10) {
          window.clearTimeout(press.timer);
          longPressRef.current = null;
        }
      },
      onTouchEnd: (event) => {
        const press = longPressRef.current;
        window.clearTimeout(press?.timer);
        longPressRef.current = null;
        // After a long press the browser would send a click that closes the
        // menu again (or follows a link); cancel it.
        if (press?.fired && event.cancelable) event.preventDefault();
      },
    };
  }

  async function sendVoice() {
    if (sendingVoice) return;
    setFrozenElapsed(voice.elapsed);
    setSendingVoice(true);
    try {
      const attachment = await voice.finish();
      if (attachment) await onSendVoice(attachment);
    } finally {
      setSendingVoice(false);
    }
  }

  function addEmoji(emoji) {
    if (editing) setEditText((current) => `${current}${emoji}`);
    else onDraftChange(`${draft}${emoji}`);
    setShowEmoji(false);
    setEmojiSearch('');
  }

  return (
    <>
      <div
        ref={listRef}
        className="p-3 flex-grow-1 overflow-auto flow-chat-messages"
        onScroll={(event) => {
          const list = event.currentTarget;
          nearBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
        }}
      >
        {messages.length === 0 ? (
          <div className="text-secondary small">{emptyLabel}</div>
        ) : (
          messages.map((message) => {
            const hasActions = messageActions(message).length > 0;
            const isLocal = message.status === 'sending' || message.status === 'failed';
            return (
              <div
                key={message.id}
                className={`mb-3 flow-chat-row ${message.isOwn ? 'text-end is-own' : ''}`}
                data-seen-id={!message.isOwn && !isLocal ? message.id : undefined}
                data-message-id={message.id}
              >
                <div
                  className={`d-inline-block p-3 rounded-3 flow-chat-bubble ${message.deleted ? 'is-deleted' : message.isOwn ? 'bg-primary text-white' : 'bg-light'} ${message.status === 'failed' ? 'is-failed' : ''} ${editing?.id === message.id ? 'is-editing' : ''} ${replyTo?.id === message.id ? 'is-replying' : ''} ${highlightId === message.id ? 'is-highlighted' : ''}`}
                  style={{ maxWidth: '85%' }}
                  {...(hasActions ? bubbleHandlers(message) : {})}
                >
                  {message.deleted && (
                    <div className="mb-1 flow-chat-deleted">
                      <i className="fa-solid fa-ban me-2" aria-hidden="true"></i>Message deleted
                    </div>
                  )}
                  {message.replyTo && !message.deleted && (
                    <button
                      type="button"
                      className="flow-chat-quote"
                      onClick={() => jumpTo(message.replyTo.id)}
                      title="Show the original message"
                    >
                      <span className="flow-chat-quote-name">{message.replyTo.senderName}</span>
                      <span className={`flow-chat-quote-text ${message.replyTo.deleted ? 'is-deleted' : ''}`}>
                        {quoteIcon(message.replyTo) && <i className={`fa-solid ${quoteIcon(message.replyTo)} me-1`} aria-hidden="true"></i>}
                        {quotePreview(message.replyTo)}
                      </span>
                    </button>
                  )}
                  {message.body && <div className="mb-1 flow-chat-body">{message.body}</div>}
                  {(message.attachments ?? []).map((att, index) => (
                    <div key={`${message.id}-att-${index}`} className="mt-2">
                      {att.kind === 'audio' || att.mimeType?.startsWith('audio/') ? (
                        <VoiceAudio src={att.dataUrl} durationMs={att.durationMs} />
                      ) : att.mimeType?.startsWith('image/') ? (
                        <a href={att.dataUrl} download={att.name} className="d-block">
                          <img src={att.dataUrl} alt={att.name} className="flow-chat-image" />
                        </a>
                      ) : (
                        <a
                          href={att.dataUrl}
                          download={att.name}
                          className={`flow-chat-file ${message.isOwn ? 'text-white' : 'text-body'}`}
                        >
                          <i className={`fa-solid ${attachmentIcon(att.kind, att.mimeType)} me-2`} aria-hidden="true"></i>
                          <span>{att.name}</span>
                        </a>
                      )}
                    </div>
                  ))}
                  <div className="small opacity-75 mt-1 flow-chat-meta">
                    <span>{message.isOwn ? 'You' : message.senderName} · {clockTime(message.createdAt) || message.time}</span>
                    {message.edited && (
                      <span className="flow-chat-edited" title={message.editedAt ? `Edited at ${clockTime(message.editedAt)}` : 'Edited'}>
                        edited{message.editedAt ? ` ${clockTime(message.editedAt)}` : ''}
                      </span>
                    )}
                    {message.isOwn && !message.deleted && <MessageStatus message={message} kind={kind} />}
                  </div>
                </div>
                {hasActions && (
                  <button
                    type="button"
                    className="flow-chat-more"
                    aria-label="Message actions"
                    aria-haspopup="menu"
                    aria-expanded={menu?.message.id === message.id}
                    title="Message actions"
                    onMouseDown={(event) => { if (menu?.message.id === message.id) event.stopPropagation(); }}
                    onClick={(event) => {
                      if (menu?.message.id === message.id) {
                        closeMenu();
                        return;
                      }
                      const rect = event.currentTarget.getBoundingClientRect();
                      openMenu(message, {
                        x: message.isOwn ? rect.right : rect.left,
                        y: rect.bottom + 4,
                        top: rect.top,
                        alignRight: message.isOwn,
                      });
                    }}
                  >
                    <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {menu && <MessageContextMenu anchor={menu.anchor} items={menu.items} variant={menu.variant} onClose={closeMenu} />}
      {chat?.confirm && <ChatConfirmDialog request={chat.confirm} onClose={chat.closeConfirm} />}
      {readInfoFor && chat?.conversationId && (
        <MessageReadInfo
          conversationId={chat.conversationId}
          message={readInfoFor}
          onClose={() => setReadInfoFor(null)}
        />
      )}

      <form
        className={`p-3 border-top flow-chat-composer ${reserveCornerSpace ? 'flow-chat-composer-corner' : ''}`}
        onSubmit={(event) => {
          if (editing) {
            event.preventDefault();
            submitEdit();
            return;
          }
          onSend(event);
        }}
      >
        {editing && (
          <div className="flow-chat-edit-bar">
            <i className="fa-solid fa-pen" aria-hidden="true"></i>
            <div className="flow-min-0 flex-grow-1">
              <div className="flow-chat-edit-title">Edit message</div>
              <div className="flow-chat-edit-original text-truncate">{editing.body || 'Attachment'}</div>
            </div>
            <button type="button" className="btn-close btn-close-sm" aria-label="Cancel editing" onClick={cancelEdit}></button>
          </div>
        )}

        {!editing && replyTo && (
          <div className="flow-chat-edit-bar flow-chat-reply-bar">
            <i className="fa-solid fa-reply" aria-hidden="true"></i>
            <button type="button" className="flow-chat-reply-target flow-min-0 flex-grow-1" onClick={() => jumpTo(replyTo.id)} title="Show the original message">
              <div className="flow-chat-edit-title">Reply to {replyTo.senderName}</div>
              <div className="flow-chat-edit-original text-truncate">
                {quoteIcon(replyTo) && <i className={`fa-solid ${quoteIcon(replyTo)} me-1`} aria-hidden="true"></i>}
                {quotePreview(replyTo)}
              </div>
            </button>
            <button type="button" className="btn-close btn-close-sm" aria-label="Cancel reply" onClick={() => setReplyTo?.(null)}></button>
          </div>
        )}

        {actionError && (
          <div className="small text-danger mb-2 d-flex align-items-center gap-2">
            <span>{actionError}</span>
            <button type="button" className="btn-close btn-close-sm" aria-label="Dismiss" onClick={() => setActionError('')}></button>
          </div>
        )}

        {!editing && pendingAttachments.length > 0 && (
          <div className="d-flex flex-wrap gap-2 mb-2">
            {pendingAttachments.map((att) => (
              <span key={att.id} className="badge text-bg-light border d-inline-flex align-items-center gap-2">
                <i className={`fa-solid ${attachmentIcon(att.kind, att.mimeType)}`} aria-hidden="true"></i>
                <span className="text-truncate" style={{ maxWidth: 140 }}>{att.name}</span>
                <button type="button" className="btn-close btn-close-sm" aria-label="Remove attachment" onClick={() => onRemoveAttachment?.(att.id)}></button>
              </span>
            ))}
          </div>
        )}

        {voice.error && !voiceMode && (
          <div className="small text-danger mb-2 d-flex align-items-center gap-2">
            <span>{voice.error}</span>
            <button type="button" className="btn-close btn-close-sm" aria-label="Dismiss" onClick={voice.clearError}></button>
          </div>
        )}

        {voiceMode ? (
          <div className="flow-chat-input-shell flow-chat-voice-bar">
            <button
              type="button"
              className="flow-chat-tool flow-chat-tool-danger"
              onClick={voice.cancel}
              disabled={sendingVoice}
              aria-label="Delete recording"
              title="Delete recording"
            >
              <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
            </button>

            <div className="flow-chat-voice-status">
              <span className={`flow-chat-voice-dot ${voice.status === 'recording' ? 'live' : ''}`} aria-hidden="true"></span>
              <span className="flow-chat-voice-timer">{formatDuration(sendingVoice ? frozenElapsed : voice.elapsed)}</span>
              <span className="flow-chat-voice-label">
                {sendingVoice ? 'Sending...' : voice.status === 'paused' ? 'Paused' : 'Recording...'}
              </span>
            </div>

            {voice.status === 'paused' ? (
              <button
                type="button"
                className="flow-chat-tool"
                onClick={voice.resume}
                disabled={sendingVoice}
                aria-label="Continue recording"
                title="Continue recording"
              >
                <i className="fa-solid fa-play" aria-hidden="true"></i>
              </button>
            ) : (
              <button
                type="button"
                className="flow-chat-tool"
                onClick={voice.pause}
                disabled={sendingVoice}
                aria-label="Pause recording"
                title="Pause recording"
              >
                <i className="fa-solid fa-pause" aria-hidden="true"></i>
              </button>
            )}

            <button
              type="button"
              className="flow-chat-send"
              onClick={sendVoice}
              disabled={sendingVoice}
              aria-label="Send voice message"
              title="Send voice message"
            >
              <i className={`fa-solid ${sendingVoice ? 'fa-spinner fa-spin' : 'fa-arrow-right'}`} aria-hidden="true"></i>
            </button>
          </div>
        ) : (
          <div className="flow-chat-input-shell">
            <div className="flow-chat-tools">
              <div className="flow-emoji-wrap position-relative">
                <button
                  type="button"
                  className="flow-chat-tool"
                  onClick={() => setShowEmoji((v) => !v)}
                  aria-label="Add emoji"
                >
                  <i className="fa-regular fa-face-smile" aria-hidden="true"></i>
                </button>
                {showEmoji && (
                  <div className="flow-emoji-picker" role="dialog" aria-label="Emoji picker">
                    <div className="flow-emoji-tabs">
                      {EMOJI_GROUPS.map((group, index) => (
                        <button
                          key={group.label}
                          type="button"
                          className={`flow-emoji-tab ${emojiGroup === index && !emojiSearch ? 'active' : ''}`}
                          title={group.label}
                          aria-label={group.label}
                          onClick={() => { setEmojiGroup(index); setEmojiSearch(''); }}
                        >
                          <i className={`fa-solid ${group.icon}`} aria-hidden="true"></i>
                        </button>
                      ))}
                    </div>
                    <input
                      className="flow-emoji-search"
                      value={emojiSearch}
                      onChange={(event) => setEmojiSearch(event.target.value)}
                      placeholder="Search emoji"
                      aria-label="Search emoji"
                    />
                    <div className="flow-emoji-grid">
                      {selectedEmojis.map((emoji, index) => (
                        <span
                          key={`${emoji}-${index}`}
                          role="button"
                          tabIndex={0}
                          className="flow-emoji-item"
                          title={emoji}
                          onClick={() => addEmoji(emoji)}
                          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') addEmoji(emoji); }}
                        >
                          {emoji}
                        </span>
                      ))}
                      {selectedEmojis.length === 0 && <span className="flow-emoji-empty small text-secondary">No emoji found</span>}
                    </div>
                  </div>
                )}
              </div>

              <input
                ref={fileRef}
                type="file"
                multiple
                className="d-none"
                onChange={(event) => {
                  onAttachFiles?.(Array.from(event.target.files ?? []));
                  event.target.value = '';
                }}
              />
              {!editing && (
                <button
                  type="button"
                  className="flow-chat-tool"
                  onClick={() => fileRef.current?.click()}
                  aria-label="Attach file"
                >
                  <i className="fa-solid fa-paperclip" aria-hidden="true"></i>
                </button>
              )}
            </div>

            <input
              ref={inputRef}
              className="flow-chat-input"
              value={editing ? editText : draft}
              onChange={(event) => (editing ? setEditText(event.target.value) : onDraftChange(event.target.value))}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return;
                if (editing) {
                  event.preventDefault();
                  cancelEdit();
                } else if (replyTo) {
                  event.preventDefault();
                  setReplyTo?.(null);
                }
              }}
              placeholder={editing ? 'Edit message' : placeholder}
              aria-label={editing ? 'Edit message' : 'Message'}
              maxLength={4000}
            />

            {canSend && (
              <button
                type="submit"
                className="flow-chat-send"
                aria-label={editing ? 'Save changes' : 'Send message'}
                title={editing ? 'Save changes' : undefined}
                disabled={savingEdit}
              >
                <i className={`fa-solid ${savingEdit ? 'fa-spinner fa-spin' : editing ? 'fa-check' : 'fa-arrow-right'}`} aria-hidden="true"></i>
              </button>
            )}

            {/* Like in messengers: the microphone sits on the right, where the
                send button appears once there is something to send. */}
            {showAudio && !canSend && (
              <button
                type="button"
                className="flow-chat-tool flow-chat-mic"
                onClick={voice.start}
                aria-label="Record voice message"
                title="Record voice message"
              >
                <i className="fa-solid fa-microphone" aria-hidden="true"></i>
              </button>
            )}
          </div>
        )}
      </form>
    </>
  );
}
