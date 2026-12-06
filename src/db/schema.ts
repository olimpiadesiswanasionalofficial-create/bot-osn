import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Peserta OSN'),
  role: text('role').notNull().default('participant'),
  bidang: text('bidang').notNull().default('Matematika'),
  school: text('school').notNull().default('SMA Negeri 1'),
  whatsappNumber: text('whatsapp_number').notNull().default('+6281200000000'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const competitions = pgTable('competitions', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  bidang: text('bidang').notNull(),
  stage: text('stage').notNull(),
  eventDate: text('event_date').notNull(),
  location: text('location').notNull(),
  status: text('status').notNull().default('Terjadwal'),
  notifyWhatsapp: boolean('notify_whatsapp').notNull().default(true),
  notifyEmail: boolean('notify_email').notNull().default(true),
  calendarEventId: text('calendar_event_id'),
  createdByUid: text('created_by_uid').notNull().default('system'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studyMaterials = pgTable('study_materials', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  bidang: text('bidang').notNull(),
  level: text('level').notNull(),
  summary: text('summary').notNull(),
  contentMarkdown: text('content_markdown').notNull(),
  docUrl: text('doc_url'),
  formUrl: text('form_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const practiceQuestions = pgTable('practice_questions', {
  id: serial('id').primaryKey(),
  bidang: text('bidang').notNull(),
  stage: text('stage').notNull(),
  questionText: text('question_text').notNull(),
  optionsJson: text('options_json').notNull(),
  correctOption: text('correct_option').notNull(),
  explanation: text('explanation').notNull(),
  pointsValue: integer('points_value').notNull().default(25),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scoreReports = pgTable('score_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  participantUid: text('participant_uid').notNull(),
  participantName: text('participant_name').notNull(),
  school: text('school').notNull(),
  bidang: text('bidang').notNull(),
  sessionTitle: text('session_title').notNull(),
  scoreEarned: integer('score_earned').notNull(),
  correctCount: integer('correct_count').notNull(),
  totalCount: integer('total_count').notNull(),
  streakCount: integer('streak_count').notNull().default(1),
  source: text('source').notNull().default('dashboard_quiz'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const botMessages = pgTable('bot_messages', {
  id: serial('id').primaryKey(),
  participantUid: text('participant_uid').notNull(),
  sender: text('sender').notNull(),
  phoneNumber: text('phone_number').notNull(),
  bidang: text('bidang').notNull(),
  commandType: text('command_type').notNull(),
  messageText: text('message_text').notNull(),
  thinkingSummary: text('thinking_summary'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  recipientName: text('recipient_name').notNull(),
  recipientChannel: text('recipient_channel').notNull(),
  recipientTarget: text('recipient_target').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  status: text('status').notNull().default('terkirim'),
  triggeredBy: text('triggered_by').notNull().default('api_sync'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  scoreReports: many(scoreReports),
}));

export const scoreReportsRelations = relations(scoreReports, ({ one }) => ({
  participant: one(users, {
    fields: [scoreReports.userId],
    references: [users.id],
  }),
}));
