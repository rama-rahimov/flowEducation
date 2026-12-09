export const DEMO_CLASSES = [
  {
    id: 'demo-class-a2',
    name: 'Group "A2"',
    type: 'Group class',
    meta: '2 students',
    members: ['Anna Koval', 'Mark Turner'],
    onlineMembers: ['Anna Koval'],
    conversationId: 'demo-conversation-a2',
  },
  {
    id: 'demo-class-anna',
    name: 'Anna Koval',
    type: 'Private class',
    meta: '1 student',
    members: ['Anna Koval'],
    onlineMembers: ['Anna Koval'],
    conversationId: 'demo-conversation-anna',
  },
  {
    id: 'demo-class-mark',
    name: 'Mark Turner',
    type: 'Private class',
    meta: '1 student',
    members: ['Mark Turner'],
    onlineMembers: [],
    conversationId: 'demo-conversation-mark',
  },
];

export const DEMO_CLASS_MESSAGES = {
  'demo-conversation-a2': [
    {
      id: 'demo-msg-a2-1',
      body: 'Good evening! Ready for the lesson.',
      senderName: 'Anna Koval',
      time: '16:48',
      isOwn: false,
    },
    {
      id: 'demo-msg-a2-2',
      body: 'We will start in a few minutes.',
      senderName: 'You',
      time: '16:49',
      isOwn: true,
    },
    {
      id: 'demo-msg-a2-3',
      body: 'Can we review the past tense again?',
      senderName: 'Mark Turner',
      time: '16:51',
      isOwn: false,
    },
  ],
  'demo-conversation-anna': [
    {
      id: 'demo-msg-anna-1',
      body: 'Good evening! Is the lesson at 18:00?',
      senderName: 'Anna Koval',
      time: '17:12',
      isOwn: false,
    },
    {
      id: 'demo-msg-anna-2',
      body: 'Yes, see you there.',
      senderName: 'You',
      time: '17:13',
      isOwn: true,
    },
  ],
  'demo-conversation-mark': [
    {
      id: 'demo-msg-mark-1',
      body: 'Can we move Tuesday to 19:00?',
      senderName: 'Mark Turner',
      time: '15:40',
      isOwn: false,
    },
    {
      id: 'demo-msg-mark-2',
      body: 'That works for me.',
      senderName: 'You',
      time: '15:42',
      isOwn: true,
    },
  ],
};

export const DEMO_CONVERSATIONS = [
  {
    id: 'demo-direct-anna',
    type: 'direct',
    title: 'Anna Koval',
    subtitle: 'Private chat',
    members: ['Anna Koval'],
    lastMessage: {
      body: 'Yes, see you there.',
      time: '17:13',
      isOwn: true,
    },
  },
  {
    id: 'demo-direct-mark',
    type: 'direct',
    title: 'Mark Turner',
    subtitle: 'Private chat',
    members: ['Mark Turner'],
    lastMessage: {
      body: 'Can we move Tuesday to 19:00?',
      time: '15:40',
      isOwn: false,
    },
  },
];

export const DEMO_MESSAGES = {
  'demo-direct-anna': DEMO_CLASS_MESSAGES['demo-conversation-anna'],
  'demo-direct-mark': DEMO_CLASS_MESSAGES['demo-conversation-mark'],
};

export function isDemoId(id) {
  return typeof id === 'string' && id.startsWith('demo-');
}
