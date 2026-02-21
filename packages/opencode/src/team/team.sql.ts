import { sqliteTable, text, integer, index, primaryKey } from "drizzle-orm/sqlite-core"
import { ProjectTable } from "../project/project.sql"
import { MessageTable, SessionTable } from "../session/session.sql"
import { Timestamps } from "../storage/schema.sql"

export const TeamTable = sqliteTable(
  "team",
  {
    id: text().primaryKey(),
    project_id: text()
      .notNull()
      .references(() => ProjectTable.id, { onDelete: "cascade" }),
    hub_session_id: text()
      .notNull()
      .references(() => SessionTable.id, { onDelete: "cascade" }),
    name: text(),
    ...Timestamps,
  },
  (table) => [index("team_project_idx").on(table.project_id), index("team_hub_session_idx").on(table.hub_session_id)],
)

export const TeamMemberTable = sqliteTable(
  "team_member",
  {
    team_id: text()
      .notNull()
      .references(() => TeamTable.id, { onDelete: "cascade" }),
    session_id: text()
      .notNull()
      .references(() => SessionTable.id, { onDelete: "cascade" }),
    role: text().notNull(),
    agent: text(),
    ...Timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.team_id, table.session_id] }),
    index("team_member_team_idx").on(table.team_id),
    index("team_member_session_idx").on(table.session_id),
  ],
)

export const TeamTaskMetaTable = sqliteTable(
  "team_task_meta",
  {
    task_session_id: text()
      .primaryKey()
      .references(() => SessionTable.id, { onDelete: "cascade" }),
    team_id: text()
      .notNull()
      .references(() => TeamTable.id, { onDelete: "cascade" }),
    status: text().notNull(),
    priority: text().notNull(),
    position: integer().notNull(),
    claim_session_id: text().references(() => SessionTable.id, { onDelete: "set null" }),
    claim_expires_at: integer(),
    claim_updated_at: integer(),
    ...Timestamps,
  },
  (table) => [
    index("team_task_meta_team_idx").on(table.team_id),
    index("team_task_meta_claim_idx").on(table.claim_session_id),
  ],
)

export const TeamMailDeliveryTable = sqliteTable(
  "team_mail_delivery",
  {
    mail_message_id: text()
      .notNull()
      .references(() => MessageTable.id, { onDelete: "cascade" }),
    recipient_session_id: text()
      .notNull()
      .references(() => SessionTable.id, { onDelete: "cascade" }),
    delivered_message_id: text().references(() => MessageTable.id, { onDelete: "cascade" }),
    delivered_at: integer(),
    ...Timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.mail_message_id, table.recipient_session_id] }),
    index("team_mail_delivery_recipient_idx").on(table.recipient_session_id),
  ],
)
