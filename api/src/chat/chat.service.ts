import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Entitlement } from '../database/entities/access.entity.js';
import {
  Conversation,
  ConversationType,
  Message,
  MessageRead,
} from '../database/entities/chat.entity.js';
import { Group, GroupMember } from '../database/entities/access.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User, UserRole } from '../database/entities/user.entity.js';
import { SendMessageDto } from './dto/send-message.dto.js';
import { CHAT_EVENTS, ChatGateway } from './chat.gateway.js';

interface Participant {
  id: string;
  name: string;
}

export type MessageStatus = 'sent' | 'read';

/** Own messages can be edited for this long after sending (checked in SQL). */
const EDIT_WINDOW_MINUTES = 5;
const EDIT_WINDOW_MS = EDIT_WINDOW_MINUTES * 60 * 1000;

/** UPDATE ... RETURNING comes back as [rows, count] from the postgres driver. */
function returnedRows<T>(result: unknown): T[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0] as T[];
  return Array.isArray(result) ? (result as T[]) : [];
}

interface Receipt {
  status: MessageStatus;
  readCount: number;
  recipientCount: number;
  readAt: Date | null;
}

interface ViewerProfiles {
  user: User;
  teacher?: TeacherProfile;
  student?: StudentProfile;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversations: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    @InjectRepository(TeacherProfile)
    private readonly teacherProfiles: Repository<TeacherProfile>,
    @InjectRepository(StudentProfile)
    private readonly studentProfiles: Repository<StudentProfile>,
    @InjectRepository(Group)
    private readonly groups: Repository<Group>,
    @InjectRepository(GroupMember)
    private readonly groupMembers: Repository<GroupMember>,
    @InjectRepository(Entitlement)
    private readonly entitlements: Repository<Entitlement>,
    @InjectRepository(MessageRead)
    private readonly reads: Repository<MessageRead>,
    private readonly gateway: ChatGateway,
  ) {}

  async listConversations(userId: string) {
    const viewer = await this.getViewer(userId);
    await this.ensureConversations(viewer);

    const groupIds = await this.visibleGroupIds(viewer);
    const linkedIds = await this.linkedProfileIds(viewer);

    const items = await this.conversations.find({
      where: this.buildConversationWhere(viewer, groupIds, linkedIds),
      relations: {
        teacher: { user: true },
        student: { user: true },
        admin: true,
        group: { members: { student: { user: true } } },
      },
    });

    const unread = await this.unreadCounts(items.map((conversation) => conversation.id), viewer.user.id);
    return Promise.all(
      items.map(async (conversation) => ({
        id: conversation.id,
        type: conversation.type,
        title: this.conversationTitle(conversation, viewer),
        subtitle: this.conversationSubtitle(conversation),
        members: this.conversationMembers(conversation, viewer),
        lastMessage: await this.lastMessage(conversation.id, viewer.user.id),
        unreadCount: unread.get(conversation.id) ?? 0,
      })),
    );
  }

  /** Messages from other people the viewer has not read yet, per conversation. */
  private async unreadCounts(conversationIds: string[], viewerId: string) {
    const result = new Map<string, number>();
    if (!conversationIds.length) return result;
    const rows: { conversationId: string; count: string }[] = await this.messages.manager.query(
      `SELECT m."conversationId", COUNT(*) AS count
       FROM messages m
       WHERE m."conversationId" = ANY($1::uuid[])
         AND m."senderId" IS DISTINCT FROM $2::uuid
         AND m."deletedAt" IS NULL
         AND NOT EXISTS (SELECT 1 FROM message_reads r WHERE r."messageId" = m.id AND r."userId" = $2::uuid)
         AND NOT EXISTS (SELECT 1 FROM message_hidden h WHERE h."messageId" = m.id AND h."userId" = $2::uuid)
         AND NOT EXISTS (SELECT 1 FROM conversation_clears c
           WHERE c."conversationId" = m."conversationId" AND c."userId" = $2::uuid AND m."createdAt" <= c."clearedAt")
       GROUP BY m."conversationId"`,
      [conversationIds, viewerId],
    );
    for (const row of rows) result.set(row.conversationId, Number(row.count) || 0);
    return result;
  }

  /** Total unread messages across the viewer's chats (for the menu badge). */
  async unreadTotal(userId: string) {
    const viewer = await this.getViewer(userId);
    await this.ensureConversations(viewer);
    const groupIds = await this.visibleGroupIds(viewer);
    const linkedIds = await this.linkedProfileIds(viewer);
    const items = await this.conversations.find({
      where: this.buildConversationWhere(viewer, groupIds, linkedIds),
      select: { id: true, type: true },
    });
    const counts = await this.unreadCounts(items.map((item) => item.id), viewer.user.id);
    let direct = 0;
    let group = 0;
    for (const item of items) {
      const count = counts.get(item.id) ?? 0;
      if (item.type === ConversationType.GROUP) group += count;
      else direct += count;
    }
    return { total: direct + group, direct, group };
  }

  /** Teacher profiles of the classes a student is in: the student can write to each of them. */
  private async classTeacherIds(viewer: ViewerProfiles) {
    if (!viewer.student) return [];
    const members = await this.groupMembers.find({
      where: { student: { id: viewer.student.id } },
      relations: { group: { teacher: true } },
    });
    return [...new Set(members.map((member) => member.group?.teacher?.id).filter((id): id is string => Boolean(id)))];
  }

  async getMessages(userId: string, conversationId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);

    // Hidden ("delete for me") and cleared ("clear chat") messages are
    // filtered per viewer; the shared rows stay untouched.
    const messages = await this.visibleMessages(conversation.id, viewer.user.id)
      .orderBy('message.createdAt', 'ASC')
      .getMany();

    const receipts = await this.receipts(conversation, messages, viewer.user.id);
    const editable = await this.editableFor(messages, viewer.user.id);
    const canModerate =
      viewer.user.role === UserRole.ADMIN || this.moderators(conversation).has(viewer.user.id);
    return messages.map((message) =>
      this.mapMessage(message, viewer.user.id, receipts.get(message.id), editable.get(message.id), canModerate),
    );
  }

  /** Edits the text of the viewer's own message, at most 5 minutes after sending. */
  async editMessage(userId: string, conversationId: string, messageId: string, body: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const message = await this.findMessage(conversation.id, messageId);

    if (message.sender?.id !== viewer.user.id) {
      throw new ForbiddenException('You can only edit your own messages');
    }
    if (message.deletedAt) throw new BadRequestException('This message was deleted');

    const text = (body ?? '').trim();
    const hasAttachments = Array.isArray(message.attachments) && message.attachments.length > 0;
    if (!text && !hasAttachments) throw new BadRequestException('Message text is required');

    // The time limit is checked with the database clock, the same clock that
    // wrote createdAt, so server time zones cannot widen the window.
    const updated = returnedRows<{ id: string }>(await this.messages.manager.query(
      `UPDATE messages SET body = $1, "editedAt" = now()
       WHERE id = $2::uuid AND "deletedAt" IS NULL
         AND "createdAt" > now() - make_interval(mins => $3::int)
       RETURNING id`,
      [text, message.id, EDIT_WINDOW_MINUTES],
    ));
    if (!updated.length) {
      throw new ForbiddenException(`Messages can only be edited within ${EDIT_WINDOW_MINUTES} minutes of sending`);
    }

    const fresh = await this.findMessage(conversation.id, message.id);
    const own = await this.broadcastMessage(conversation, fresh, viewer.user.id, CHAT_EVENTS.messageUpdated);
    return own;
  }

  /** "Delete for everyone": sender (or an admin in their support chat). */
  async deleteForEveryone(userId: string, conversationId: string, messageId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const message = await this.findMessage(conversation.id, messageId);

    const isSender = message.sender?.id === viewer.user.id;
    const isAdmin = viewer.user.role === UserRole.ADMIN;
    // The teacher of a group moderates that group's chat.
    const isGroupTeacher = Boolean(
      conversation.group?.teacher?.user?.id && conversation.group.teacher.user.id === viewer.user.id,
    );
    if (!isSender && !isAdmin && !isGroupTeacher) {
      throw new ForbiddenException('You can only delete your own messages for everyone');
    }

    if (!message.deletedAt) {
      await this.messages.manager.query(
        `UPDATE messages SET body = '', attachments = NULL, "deletedAt" = now(), "deletedById" = $2::uuid
         WHERE id = $1::uuid AND "deletedAt" IS NULL`,
        [message.id, viewer.user.id],
      );
    }

    const fresh = await this.findMessage(conversation.id, message.id);
    return this.broadcastMessage(conversation, fresh, viewer.user.id, CHAT_EVENTS.messageDeleted, {
      scope: 'everyone',
    });
  }

  /** "Delete for me": hides one message for the viewer only. */
  async hideMessage(userId: string, conversationId: string, messageId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const message = await this.findMessage(conversation.id, messageId);

    await this.messages.manager.query(
      `INSERT INTO message_hidden ("messageId", "userId", "hiddenAt")
       VALUES ($1::uuid, $2::uuid, now())
       ON CONFLICT ("messageId", "userId") DO NOTHING`,
      [message.id, viewer.user.id],
    );

    // Only the viewer's own tabs and devices hear about it.
    this.gateway.emitToUser(viewer.user.id, CHAT_EVENTS.messageDeleted, {
      conversationId: conversation.id,
      messageId: message.id,
      scope: 'me',
    });
    return { hidden: true, messageId: message.id };
  }

  /** "Clear chat": hides the whole history so far for the viewer only. */
  async clearConversation(userId: string, conversationId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);

    await this.messages.manager.query(
      `INSERT INTO conversation_clears ("conversationId", "userId", "clearedAt")
       VALUES ($1::uuid, $2::uuid, now())
       ON CONFLICT ("conversationId", "userId") DO UPDATE SET "clearedAt" = now()`,
      [conversation.id, viewer.user.id],
    );

    this.gateway.emitToUser(viewer.user.id, CHAT_EVENTS.conversationCleared, {
      conversationId: conversation.id,
    });
    return { cleared: true };
  }

  private visibleMessages(conversationId: string, viewerId: string) {
    return this.messages
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .leftJoinAndSelect('message.replyTo', 'replyTo')
      .leftJoinAndSelect('replyTo.sender', 'replySender')
      .where('message."conversationId" = :conversationId', { conversationId })
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM message_hidden hidden
          WHERE hidden."messageId" = message.id AND hidden."userId" = :viewerId)`,
        { viewerId },
      )
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM conversation_clears cleared
          WHERE cleared."conversationId" = message."conversationId"
            AND cleared."userId" = :viewerId
            AND message."createdAt" <= cleared."clearedAt")`,
        { viewerId },
      );
  }

  private async findMessage(conversationId: string, messageId: string) {
    const message = await this.messages.findOne({
      where: { id: messageId, conversation: { id: conversationId } },
      relations: { sender: true, replyTo: { sender: true } },
    });
    if (!message) throw new NotFoundException('Message not found');
    return message;
  }

  /** Remaining edit time (ms) for the viewer's own messages, by the DB clock. */
  private async editableFor(messages: Message[], viewerId: string) {
    const result = new Map<string, number>();
    const own = messages.filter((m) => m.sender?.id === viewerId && !m.deletedAt);
    if (!own.length) return result;
    const rows: { id: string; ms: string | number }[] = await this.messages.manager.query(
      `SELECT id, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM ("createdAt" + make_interval(mins => $2::int) - now())) * 1000)) AS ms
       FROM messages WHERE id = ANY($1::uuid[])`,
      [own.map((m) => m.id), EDIT_WINDOW_MINUTES],
    );
    for (const row of rows) result.set(row.id, Number(row.ms) || 0);
    return result;
  }

  /** Sends a changed message to every participant, mapped for each of them. */
  private async broadcastMessage(
    conversation: Conversation,
    message: Message,
    actorId: string,
    event: string,
    extra: Record<string, unknown> = {},
  ) {
    const people = this.participants(conversation);
    if (!people.some((p) => p.id === actorId)) people.push({ id: actorId, name: '' });
    const senderId = message.sender?.id;
    const receipts = senderId ? await this.receipts(conversation, [message], senderId) : new Map();
    const editable = senderId ? await this.editableFor([message], senderId) : new Map();

    const moderators = this.moderators(conversation);
    let actorView: Record<string, unknown> | null = null;
    for (const person of people) {
      const isSender = person.id === senderId;
      const mapped = this.mapMessage(
        message,
        person.id,
        isSender ? receipts.get(message.id) : undefined,
        isSender ? editable.get(message.id) : undefined,
        moderators.has(person.id),
      );
      if (person.id === actorId) actorView = mapped;
      this.gateway.emitToUser(person.id, event, {
        conversationId: conversation.id,
        messageId: message.id,
        message: mapped,
        ...extra,
      });
    }
    return actorView ?? this.mapMessage(message, actorId);
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const body = (dto.body ?? '').trim();
    const attachments = Array.isArray(dto.attachments) ? dto.attachments : [];

    if (!body && attachments.length === 0) {
      throw new BadRequestException('Message body or attachment is required');
    }

    // A reply must point at a message of the same chat that still exists.
    let replyTo: Message | null = null;
    if (dto.replyToId) {
      replyTo = await this.messages.findOne({
        where: { id: dto.replyToId, conversation: { id: conversation.id } },
        relations: { sender: true },
      });
      if (!replyTo || replyTo.deletedAt) {
        throw new BadRequestException('The message you are replying to is not available');
      }
    }

    const message = this.messages.create({
      conversation,
      sender: viewer.user,
      body,
      attachments,
      replyTo,
    });

    const saved = await this.messages.save(message);
    const full = { ...saved, sender: viewer.user, replyTo } as Message;
    const recipients = this.participants(conversation).filter((p) => p.id !== viewer.user.id);
    const receipt: Receipt = {
      status: 'sent',
      readCount: 0,
      recipientCount: recipients.length,
      readAt: null,
    };

    const moderators = this.moderators(conversation);
    for (const recipient of recipients) {
      this.gateway.emitToUser(recipient.id, CHAT_EVENTS.messageNew, {
        conversationId: conversation.id,
        message: this.mapMessage(full, recipient.id, undefined, undefined, moderators.has(recipient.id)),
      });
    }
    // The sender's other tabs and devices get the message too.
    const own = this.mapMessage(full, viewer.user.id, receipt, EDIT_WINDOW_MS);
    this.gateway.emitToUser(viewer.user.id, CHAT_EVENTS.messageNew, {
      conversationId: conversation.id,
      message: own,
    });

    return own;
  }

  /**
   * Marks every message from other people up to `messageId` (inclusive) as
   * read by the viewer. The client calls this only for messages it actually
   * showed on screen in an open chat.
   */
  async markRead(userId: string, conversationId: string, messageId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const target = await this.messages.findOne({
      where: { id: messageId, conversation: { id: conversation.id } },
    });
    if (!target) throw new NotFoundException('Message not found');

    const inserted: { messageId: string }[] = await this.messages.manager.query(
      `INSERT INTO message_reads ("messageId", "userId", "readAt")
       SELECT m.id, $1::uuid, now()
       FROM messages m
       WHERE m."conversationId" = $2::uuid
         AND m."senderId" IS DISTINCT FROM $1::uuid
         AND m."createdAt" <= (SELECT "createdAt" FROM messages WHERE id = $3::uuid)
       ON CONFLICT ("messageId", "userId") DO NOTHING
       RETURNING "messageId"`,
      [viewer.user.id, conversation.id, target.id],
    );

    if (inserted.length) {
      await this.notifySenders(conversation, inserted.map((row) => row.messageId));
    }

    return { marked: inserted.length };
  }

  /** "Message info": who read a message and who has not. Sender only. */
  async readInfo(userId: string, conversationId: string, messageId: string) {
    const viewer = await this.getViewer(userId);
    const conversation = await this.getAccessibleConversation(conversationId, viewer);
    const message = await this.messages.findOne({
      where: { id: messageId, conversation: { id: conversation.id } },
      relations: { sender: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (message.sender?.id !== viewer.user.id) {
      throw new ForbiddenException('Only the sender can see who read this message');
    }

    const recipients = this.participants(conversation).filter((p) => p.id !== viewer.user.id);
    const rows: { userId: string; readAt: Date }[] = await this.messages.manager.query(
      `SELECT "userId", "readAt" FROM message_reads WHERE "messageId" = $1::uuid`,
      [message.id],
    );
    const readAtByUser = new Map(rows.map((row) => [row.userId, row.readAt]));

    const read = recipients
      .filter((p) => readAtByUser.has(p.id))
      .map((p) => ({ userId: p.id, name: p.name, readAt: readAtByUser.get(p.id) }))
      .sort((a, b) => new Date(a.readAt!).getTime() - new Date(b.readAt!).getTime());
    const unread = recipients
      .filter((p) => !readAtByUser.has(p.id))
      .map((p) => ({ userId: p.id, name: p.name }));

    return { messageId: message.id, createdAt: message.createdAt, read, unread };
  }

  /** Sends fresh read statuses to the authors of the given messages. */
  private async notifySenders(conversation: Conversation, messageIds: string[]) {
    const messages = await this.messages.find({
      where: { id: In(messageIds) },
      relations: { sender: true },
    });
    const bySender = new Map<string, Message[]>();
    for (const message of messages) {
      const senderId = message.sender?.id;
      if (!senderId) continue;
      bySender.set(senderId, [...(bySender.get(senderId) ?? []), message]);
    }

    for (const [senderId, own] of bySender) {
      const receipts = await this.receipts(conversation, own, senderId);
      this.gateway.emitToUser(senderId, CHAT_EVENTS.messageStatus, {
        conversationId: conversation.id,
        updates: own.map((message) => ({ id: message.id, ...receipts.get(message.id) })),
      });
    }
  }

  /** Read statuses of the viewer's own messages, counted against current members. */
  private async receipts(conversation: Conversation, messages: Message[], viewerId: string) {
    const result = new Map<string, Receipt>();
    const own = messages.filter((message) => message.sender?.id === viewerId);
    if (!own.length) return result;

    const recipientIds = new Set(
      this.participants(conversation).map((p) => p.id).filter((id) => id !== viewerId),
    );
    const rows: { messageId: string; userId: string; readAt: Date }[] = await this.messages.manager.query(
      `SELECT "messageId", "userId", "readAt" FROM message_reads WHERE "messageId" = ANY($1::uuid[])`,
      [own.map((message) => message.id)],
    );

    for (const message of own) {
      const readers = rows.filter((row) => row.messageId === message.id && recipientIds.has(row.userId));
      const readCount = readers.length;
      const lastReadAt = readers.reduce<Date | null>(
        (latest, row) => (!latest || new Date(row.readAt) > latest ? new Date(row.readAt) : latest),
        null,
      );
      const allRead = recipientIds.size > 0 && readCount >= recipientIds.size;
      result.set(message.id, {
        status: allRead ? 'read' : 'sent',
        readCount,
        recipientCount: recipientIds.size,
        readAt: allRead ? lastReadAt : null,
      });
    }
    return result;
  }

  /** Everyone who can see the conversation right now. */
  private participants(conversation: Conversation): Participant[] {
    const people = new Map<string, string>();
    const add = (user?: User | null) => {
      if (user?.id && !people.has(user.id)) people.set(user.id, user.displayName ?? user.email ?? 'User');
    };
    add(conversation.teacher?.user);
    add(conversation.group?.teacher?.user);
    add(conversation.student?.user);
    add(conversation.admin);
    for (const member of conversation.group?.members ?? []) add(member.student?.user);
    return Array.from(people, ([id, name]) => ({ id, name }));
  }

  private async getViewer(userId: string): Promise<ViewerProfiles> {
    const foundUser = await this.userById(userId);
    const teacher = foundUser.role === UserRole.TEACHER
      ? (await this.teacherProfiles.findOne({ where: { user: { id: userId } } })) ?? undefined
      : undefined;
    const student = foundUser.role === UserRole.STUDENT
      ? (await this.studentProfiles.findOne({ where: { user: { id: userId } } })) ?? undefined
      : undefined;

    return { user: foundUser, teacher, student };
  }

  private async userById(userId: string) {
    const user = await this.teacherProfiles.manager.findOne(User, {
      where: { id: userId },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private buildConversationWhere(
    viewer: ViewerProfiles,
    groupIds: string[],
    linkedIds: string[],
  ) {
    if (viewer.user.role === UserRole.ADMIN) {
      return { type: ConversationType.DIRECT, admin: { id: viewer.user.id } };
    }

    if (viewer.teacher) {
      // Private chats only with the teacher's own students, class chats of the
      // teacher's classes and the teacher's support chat with the admin.
      const conditions: Record<string, unknown>[] = [
        { type: ConversationType.DIRECT, teacher: { id: viewer.teacher.id }, admin: { id: Not(IsNull()) } },
      ];
      if (linkedIds.length) {
        conditions.push({
          type: ConversationType.DIRECT,
          teacher: { id: viewer.teacher.id },
          student: { id: In(linkedIds) },
          admin: IsNull(),
        });
      }
      if (groupIds.length) conditions.push({ group: { id: In(groupIds) } });
      return conditions;
    }

    if (!viewer.student) return { id: IsNull() };

    const conditions: Record<string, unknown>[] = [];

    // Private chats only with the student's own teachers.
    if (linkedIds.length) {
      conditions.push({
        type: ConversationType.DIRECT,
        student: { id: viewer.student.id },
        teacher: { id: In(linkedIds) },
        admin: IsNull(),
      });
    }

    if (groupIds.length) {
      conditions.push({ group: { id: In(groupIds) } });
    }
    // The support chat with the admin is not a regular conversation for students:
    // it opens only from the Support Chat button (GET /conversations/support).
    // Direct chats here are with teachers only (admin IS NULL).

    // An empty OR-list would match every row: match none instead.
    return conditions.length ? conditions : { id: IsNull() };
  }

  /**
   * The other side of the teacher–student link. A student belongs to the
   * teacher who invited them (an access record) and to the teachers of the
   * classes they are in; nobody else. For a teacher: student profile ids,
   * for a student: teacher profile ids.
   */
  private async linkedProfileIds(viewer: ViewerProfiles): Promise<string[]> {
    const ids = new Set<string>();

    if (viewer.teacher) {
      const [records, members] = await Promise.all([
        this.entitlements.find({
          where: { teacher: { id: viewer.teacher.id } },
          relations: { student: true },
        }),
        this.groupMembers.find({
          where: { group: { teacher: { id: viewer.teacher.id } } },
          relations: { student: true },
        }),
      ]);
      for (const item of [...records, ...members]) if (item.student?.id) ids.add(item.student.id);
      return [...ids];
    }

    if (viewer.student) {
      const records = await this.entitlements.find({
        where: { student: { id: viewer.student.id } },
        relations: { teacher: true },
      });
      for (const record of records) if (record.teacher?.id) ids.add(record.teacher.id);
      for (const id of await this.classTeacherIds(viewer)) ids.add(id);
    }

    return [...ids];
  }

  private async visibleGroupIds(viewer: ViewerProfiles) {
    if (viewer.teacher) {
      const groups = await this.groups.find({
        where: { teacher: { id: viewer.teacher.id } },
      });
      return groups.map((group) => group.id);
    }

    if (!viewer.student) return [];

    const members = await this.groupMembers.find({
      where: { student: { id: viewer.student.id } },
      relations: { group: true },
    });

    return members.map((member) => member.group.id);
  }

  private async ensureConversations(viewer: ViewerProfiles) {
    if (viewer.user.role === UserRole.ADMIN) return;

    const linkedIds = await this.linkedProfileIds(viewer);

    if (viewer.teacher) {
      for (const studentId of linkedIds) {
        await this.ensureDirect(viewer.teacher, { id: studentId } as StudentProfile);
      }
    }

    if (viewer.student) {
      for (const teacherId of linkedIds) {
        await this.ensureDirect({ id: teacherId } as TeacherProfile, viewer.student);
      }
    }

    const groupIds = await this.visibleGroupIds(viewer);
    for (const groupId of groupIds) {
      const group = await this.groups.findOne({
        where: { id: groupId },
        relations: { teacher: true },
      });
      if (!group) continue;
      const existing = await this.conversations.findOne({ where: { group: { id: group.id } } });
      if (!existing) {
        await this.conversations.save(this.conversations.create({
          type: ConversationType.GROUP,
          teacher: group.teacher,
          group,
        }));
      }
    }
  }

  async getOrCreateSupportConversation(userId: string) {
    const viewer = await this.getViewer(userId);
    if (viewer.user.role === UserRole.ADMIN) {
      throw new ForbiddenException('Admins do not have support chats');
    }
    const admin = await this.teacherProfiles.manager.findOne(User, {
      where: { role: UserRole.ADMIN },
      order: { createdAt: 'ASC' },
    });
    if (!admin) throw new NotFoundException('Admin not found');

    let conversation = await this.conversations.findOne({
      where: viewer.teacher
        ? { type: ConversationType.DIRECT, teacher: { id: viewer.teacher.id }, admin: { id: admin.id } }
        : { type: ConversationType.DIRECT, student: { id: viewer.student!.id }, admin: { id: admin.id } },
      relations: { teacher: { user: true }, student: { user: true }, admin: true },
    });

    if (!conversation) {
      conversation = await this.conversations.save(this.conversations.create({
        type: ConversationType.DIRECT,
        teacher: viewer.teacher,
        student: viewer.student,
        admin,
      }));
      conversation = await this.conversations.findOne({
        where: { id: conversation.id },
        relations: { teacher: { user: true }, student: { user: true }, admin: true },
      }) as Conversation;
    }

    return {
      id: conversation.id,
      type: conversation.type,
      title: 'Admin',
      subtitle: 'Support chat',
      members: ['Admin'],
      lastMessage: await this.lastMessage(conversation.id, viewer.user.id),
    };
  }

  private async ensureDirect(teacher: TeacherProfile, student: StudentProfile) {
    const where = {
      type: ConversationType.DIRECT,
      teacher: { id: teacher.id },
      student: { id: student.id },
    };

    const existing = await this.conversations.findOne({ where });
    if (existing) return existing;

    // Several requests (e.g. the first dashboard load) can get here at once.
    // ON CONFLICT DO NOTHING lets the partial unique index UQ_direct_conversation
    // absorb the race instead of failing with 23505; then read whichever row won.
    await this.conversations
      .createQueryBuilder()
      .insert()
      .into(Conversation)
      .values({
        type: ConversationType.DIRECT,
        teacher: { id: teacher.id },
        student: { id: student.id },
      })
      .orIgnore()
      .execute();

    return this.conversations.findOneOrFail({ where });
  }

  private async getAccessibleConversation(
    conversationId: string,
    viewer: ViewerProfiles,
  ) {
    const conversation = await this.conversations.findOne({
      where: { id: conversationId },
      relations: {
        teacher: { user: true },
        student: { user: true },
        admin: true,
        group: {
          teacher: { user: true },
          members: { student: { user: true } },
        },
      },
    });

    if (!conversation) throw new NotFoundException('Conversation not found');

    const isTeacher = Boolean(viewer.teacher && conversation.teacher?.id === viewer.teacher.id);
    const isStudent = Boolean(viewer.student && conversation.student?.id === viewer.student.id);
    const isGroupMember = Boolean(
      viewer.student &&
        conversation.group?.members?.some((member) => member.student.id === viewer.student?.id),
    );
    const isAdmin = Boolean(
      viewer.user.role === UserRole.ADMIN && conversation.admin?.id === viewer.user.id,
    );

    if (!isTeacher && !isStudent && !isGroupMember && !isAdmin) {
      throw new ForbiddenException('Conversation is not available');
    }

    // A private teacher–student chat stays open only while they are linked
    // (older data may hold chats with someone else's teacher or student).
    if (conversation.type === ConversationType.DIRECT && !conversation.admin && !conversation.group) {
      const otherId = viewer.teacher ? conversation.student?.id : conversation.teacher?.id;
      const linked = await this.linkedProfileIds(viewer);
      if (!otherId || !linked.includes(otherId)) {
        throw new ForbiddenException('Conversation is not available');
      }
    }

    return conversation;
  }

  private conversationTitle(
    conversation: Conversation,
    viewer: ViewerProfiles,
  ) {
    if (conversation.group) return conversation.group.name;

    if (conversation.admin) {
      if (viewer.user.role === UserRole.ADMIN) {
        return conversation.teacher?.user?.displayName ?? conversation.student?.user?.displayName ?? 'User';
      }
      return 'Admin';
    }

    if (conversation.type === ConversationType.DIRECT) {
      if (viewer.teacher) {
        return conversation.student?.user?.displayName ??
          conversation.student?.user?.email ??
          'Student';
      }

      return conversation.teacher?.user?.displayName ??
        conversation.teacher?.user?.email ??
        'Teacher';
    }

    return 'Conversation';
  }

  private conversationSubtitle(conversation: Conversation) {
    if (conversation.group) {
      const count = conversation.group.members?.length ?? 0;
      return `${count} student${count === 1 ? '' : 's'}`;
    }
    if (conversation.admin) return 'Support chat';

    return conversation.type === ConversationType.DIRECT
      ? 'Private chat'
      : 'Conversation';
  }

  private conversationMembers(
    conversation: Conversation,
    viewer: ViewerProfiles,
  ) {
    if (conversation.group) {
      const names = (conversation.group.members ?? []).map(
        (member) =>
          member.student.user?.displayName ?? member.student.user?.email ?? 'Student',
      );
      const teacherName =
        conversation.teacher?.user?.displayName ??
        conversation.teacher?.user?.email ??
        'Teacher';
      return [teacherName, ...names];
    }

    // Direct chat: the other person, with the photo saved in their profile.
    const other = viewer.teacher ? conversation.student?.user : conversation.teacher?.user;
    return other
      ? [{ id: other.id, name: other.displayName ?? other.email, avatarUrl: other.avatarUrl ?? null }]
      : [];
  }

  private async lastMessage(conversationId: string, viewerId: string) {
    const message = await this.visibleMessages(conversationId, viewerId)
      .orderBy('message.createdAt', 'DESC')
      .getOne();

    return message ? this.mapMessage(message, viewerId) : null;
  }

  /**
   * Users who may delete anyone's message for everyone in this chat: the
   * teacher of a group chat and the admin of a support chat.
   */
  private moderators(conversation: Conversation) {
    const ids = new Set<string>();
    const groupTeacherId = conversation.group?.teacher?.user?.id;
    if (groupTeacherId) ids.add(groupTeacherId);
    if (conversation.admin?.id) ids.add(conversation.admin.id);
    return ids;
  }

  private mapMessage(
    message: Message,
    viewerId: string,
    receipt?: Receipt,
    editableForMs?: number,
    canModerate = false,
  ) {
    const sender = message.sender;
    const senderName = sender?.displayName ?? sender?.email ?? 'Unknown';
    const isOwn = sender?.id === viewerId;
    const deleted = Boolean(message.deletedAt);

    return {
      id: message.id,
      body: deleted ? '' : message.body,
      attachments: !deleted && Array.isArray(message.attachments) ? message.attachments : [],
      createdAt: message.createdAt,
      time: this.formatTime(message.createdAt),
      senderId: sender?.id,
      senderName,
      isOwn,
      edited: !deleted && Boolean(message.editedAt),
      editedAt: deleted ? null : message.editedAt ?? null,
      deleted,
      replyTo: !deleted && message.replyTo ? this.mapQuote(message.replyTo) : null,
      canDeleteForEveryone: !deleted && (isOwn || canModerate),
      ...(isOwn && !deleted
        ? {
            editableForMs: editableForMs ?? 0,
            status: receipt?.status ?? 'sent',
            readCount: receipt?.readCount ?? 0,
            recipientCount: receipt?.recipientCount ?? 0,
            readAt: receipt?.readAt ?? null,
          }
        : {}),
    };
  }

  /** A short snapshot of the replied-to message, shown as a quote. */
  private mapQuote(quoted: Message) {
    const deleted = Boolean(quoted.deletedAt);
    const first = !deleted && Array.isArray(quoted.attachments)
      ? (quoted.attachments[0] as { kind?: string; mimeType?: string } | undefined)
      : undefined;
    const attachmentKind = !first
      ? null
      : first.kind === 'audio' || first.mimeType?.startsWith('audio/')
        ? 'audio'
        : first.mimeType?.startsWith('image/')
          ? 'image'
          : 'file';
    const body = deleted ? '' : (quoted.body ?? '');
    return {
      id: quoted.id,
      senderId: quoted.sender?.id ?? null,
      senderName: quoted.sender?.displayName ?? quoted.sender?.email ?? 'Unknown',
      body: body.length > 200 ? `${body.slice(0, 200)}…` : body,
      attachmentKind,
      deleted,
    };
  }

  private formatTime(value: Date) {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(value));
  }
}
