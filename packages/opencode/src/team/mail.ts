import { Bus } from "@/bus"
import { Agent } from "@/agent/agent"
import { Identifier } from "@/id/id"
import { Provider } from "@/provider/provider"
import { MessageTable, PartTable } from "@/session/session.sql"
import { MessageV2 } from "@/session/message-v2"
import { Database, and, eq, isNull } from "@/storage/db"
import { fn } from "@/util/fn"
import z from "zod"
import { TeamMailDeliveryTable } from "./team.sql"
import { members, get } from "./service"

async function agentName() {
  return Agent.defaultAgent()
}

async function modelForSession(sessionID: string) {
  for await (const msg of MessageV2.stream(sessionID)) {
    if (msg.info.role !== "user") continue
    return msg.info.model
  }
  return Provider.defaultModel()
}

function insertUserText(input: {
  db: Database.TxOrDb
  sessionID: string
  agent: string
  model: { providerID: string; modelID: string }
  text: string
  time: number
}) {
  const msg: MessageV2.User = {
    id: Identifier.ascending("message"),
    role: "user",
    sessionID: input.sessionID,
    time: {
      created: input.time,
    },
    agent: input.agent,
    model: input.model,
  }

  const { id, sessionID, ...data } = msg
  input.db
    .insert(MessageTable)
    .values({
      id,
      session_id: sessionID,
      time_created: msg.time.created,
      data,
    })
    .onConflictDoUpdate({ target: MessageTable.id, set: { data } })
    .run()
  Database.effect(() => Bus.publish(MessageV2.Event.Updated, { info: msg }))

  const part: MessageV2.TextPart = {
    id: Identifier.ascending("part"),
    messageID: msg.id,
    sessionID: msg.sessionID,
    type: "text",
    text: input.text,
  }
  const { id: partID, sessionID: partSessionID, messageID: partMessageID, ...partData } = part
  input.db
    .insert(PartTable)
    .values({
      id: partID,
      message_id: partMessageID,
      session_id: partSessionID,
      time_created: input.time,
      data: partData,
    })
    .onConflictDoUpdate({ target: PartTable.id, set: { data: partData } })
    .run()
  Database.effect(() => Bus.publish(MessageV2.Event.PartUpdated, { part }))

  return msg.id
}

export const sendMail = fn(
  z.object({
    teamID: Identifier.schema("team"),
    fromSessionID: Identifier.schema("session").optional(),
    toSessionID: Identifier.schema("session").optional(),
    content: z.string(),
  }),
  async (input) => {
    const team = await get(input.teamID)
    const ms = await members(team.id)
    const ids = ms.map((m) => m.sessionID)
    if (input.toSessionID && !ids.includes(input.toSessionID)) {
      throw new Error("recipient is not a team member")
    }
    const recipients = input.toSessionID ? [input.toSessionID] : ids.filter((id) => id !== team.hubSessionID)

    const now = Date.now()
    const agent = await agentName()
    const model = await modelForSession(team.hubSessionID)

    const mailMessageID = Database.transaction((db) =>
      insertUserText({
        db,
        sessionID: team.hubSessionID,
        agent,
        model,
        time: now,
        text: [
          "[Team mail]",
          `Team: ${team.id}`,
          input.fromSessionID ? `From: ${input.fromSessionID}` : "",
          input.toSessionID ? `To: ${input.toSessionID}` : "Broadcast",
          "",
          input.content.trimEnd(),
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    )

    const delivered = await Promise.all(
      recipients.map((recipientSessionID) =>
        deliverImpl({
          teamID: team.id,
          mailMessageID,
          recipientSessionID,
          content: input.content,
        }),
      ),
    )

    return {
      mailMessageID,
      recipients: recipients.map((id, i) => ({ sessionID: id, deliveredMessageID: delivered[i] })),
    }
  },
)

export const deliverMail = fn(
  z.object({
    teamID: Identifier.schema("team"),
    mailMessageID: Identifier.schema("message"),
    recipientSessionID: Identifier.schema("session"),
    content: z.string(),
  }),
  async (input) => {
    const ms = await members(input.teamID)
    if (!ms.some((m) => m.sessionID === input.recipientSessionID)) {
      throw new Error("recipient is not a team member")
    }
    return deliverImpl(input)
  },
)

async function deliverImpl(input: {
  teamID: string
  mailMessageID: string
  recipientSessionID: string
  content: string
}) {
  const now = Date.now()

  const existing = Database.use((db) =>
    db
      .select({ delivered: TeamMailDeliveryTable.delivered_message_id })
      .from(TeamMailDeliveryTable)
      .where(
        and(
          eq(TeamMailDeliveryTable.mail_message_id, input.mailMessageID),
          eq(TeamMailDeliveryTable.recipient_session_id, input.recipientSessionID),
        ),
      )
      .get(),
  )
  if (existing?.delivered) return existing.delivered

  const agent = await agentName()
  const model = await modelForSession(input.recipientSessionID)

  return Database.transaction((db) => {
    db.insert(TeamMailDeliveryTable)
      .values({
        mail_message_id: input.mailMessageID,
        recipient_session_id: input.recipientSessionID,
        delivered_message_id: null,
        delivered_at: null,
        time_created: now,
        time_updated: now,
      })
      .onConflictDoNothing()
      .run()

    const row = db
      .select()
      .from(TeamMailDeliveryTable)
      .where(
        and(
          eq(TeamMailDeliveryTable.mail_message_id, input.mailMessageID),
          eq(TeamMailDeliveryTable.recipient_session_id, input.recipientSessionID),
        ),
      )
      .get()
    if (!row) throw new Error("delivery row missing")
    if (row.delivered_message_id) return row.delivered_message_id

    const deliveredMessageID = insertUserText({
      db,
      sessionID: input.recipientSessionID,
      agent,
      model,
      time: now,
      text: ["[Team mail]", `Team: ${input.teamID}`, "", input.content.trimEnd()].join("\n"),
    })

    db.update(TeamMailDeliveryTable)
      .set({
        delivered_message_id: deliveredMessageID,
        delivered_at: now,
        time_updated: now,
      })
      .where(
        and(
          eq(TeamMailDeliveryTable.mail_message_id, input.mailMessageID),
          eq(TeamMailDeliveryTable.recipient_session_id, input.recipientSessionID),
          isNull(TeamMailDeliveryTable.delivered_message_id),
        ),
      )
      .run()

    return deliveredMessageID
  })
}
