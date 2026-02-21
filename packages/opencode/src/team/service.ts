import { Bus } from "@/bus"
import { Identifier } from "@/id/id"
import { Instance } from "@/project/instance"
import { SessionTable } from "@/session/session.sql"
import { Session } from "@/session"
import { Database, and, asc, desc, eq, isNull, lt, or } from "@/storage/db"
import { fn } from "@/util/fn"
import z from "zod"
import { TeamMemberTable, TeamTable, TeamTaskMetaTable } from "./team.sql"
import { Event, member, task, team } from "./schema"

export const create = fn(
  z.object({
    hubSessionID: Identifier.schema("session"),
    name: z.string().optional(),
  }),
  async (input) => {
    const hub = await Session.get(input.hubSessionID)
    if (hub.projectID !== Instance.project.id) throw new Error("team hub must belong to current project")

    const now = Date.now()
    const teamID = Identifier.ascending("team")
    Database.transaction((db) => {
      db.insert(TeamTable)
        .values({
          id: teamID,
          project_id: Instance.project.id,
          hub_session_id: input.hubSessionID,
          name: input.name,
          time_created: now,
          time_updated: now,
        })
        .run()
      db.insert(TeamMemberTable)
        .values({
          team_id: teamID,
          session_id: input.hubSessionID,
          role: "lead",
          agent: null,
          time_created: now,
          time_updated: now,
        })
        .run()
    })

    await Session.setTeam({ sessionID: input.hubSessionID, teamID })
    const info = await get(teamID)
    Bus.publish(Event.Created, { info })
    Bus.publish(Event.Updated, { info })
    return info
  },
)

export const get = fn(Identifier.schema("team"), async (teamID) => {
  const row = Database.use((db) => db.select().from(TeamTable).where(eq(TeamTable.id, teamID)).get())
  if (!row) throw new Error(`Team not found: ${teamID}`)
  return team(row)
})

export const getBySession = fn(Identifier.schema("session"), async (sessionID) => {
  const row = Database.use((db) =>
    db.select({ teamID: SessionTable.team_id }).from(SessionTable).where(eq(SessionTable.id, sessionID)).get(),
  )
  if (!row?.teamID) return
  return get(row.teamID)
})

export const members = fn(Identifier.schema("team"), async (teamID) => {
  const rows = Database.use((db) =>
    db
      .select()
      .from(TeamMemberTable)
      .where(eq(TeamMemberTable.team_id, teamID))
      .orderBy(asc(TeamMemberTable.session_id))
      .all(),
  )
  return rows.map(member)
})

export const addMember = fn(
  z.object({
    teamID: Identifier.schema("team"),
    sessionID: Identifier.schema("session"),
    role: z.string().default("member"),
    agent: z.string().optional(),
  }),
  async (input) => {
    const now = Date.now()
    Database.transaction((db) => {
      db.insert(TeamMemberTable)
        .values({
          team_id: input.teamID,
          session_id: input.sessionID,
          role: input.role,
          agent: input.agent,
          time_created: now,
          time_updated: now,
        })
        .onConflictDoNothing()
        .run()
    })

    await Session.setTeam({ sessionID: input.sessionID, teamID: input.teamID })
    const row = Database.use((db) =>
      db
        .select()
        .from(TeamMemberTable)
        .where(and(eq(TeamMemberTable.team_id, input.teamID), eq(TeamMemberTable.session_id, input.sessionID)))
        .get(),
    )
    if (row) Bus.publish(Event.MemberUpdated, { member: member(row) })
    return true
  },
)

export const tasks = fn(Identifier.schema("team"), async (teamID) => {
  const rows = Database.use((db) =>
    db
      .select()
      .from(TeamTaskMetaTable)
      .where(eq(TeamTaskMetaTable.team_id, teamID))
      .orderBy(asc(TeamTaskMetaTable.position), asc(TeamTaskMetaTable.task_session_id))
      .all(),
  )
  return rows.map(task)
})

export const createTask = fn(
  z.object({
    teamID: Identifier.schema("team"),
    content: z.string(),
    priority: z.string().default("medium"),
  }),
  async (input) => {
    const t = await get(input.teamID)
    const session = await Session.create({
      parentID: t.hubSessionID,
      teamID: input.teamID,
      title: input.content,
    })

    const now = Date.now()
    const meta = Database.transaction((db) => {
      const last = db
        .select({ position: TeamTaskMetaTable.position })
        .from(TeamTaskMetaTable)
        .where(eq(TeamTaskMetaTable.team_id, input.teamID))
        .orderBy(desc(TeamTaskMetaTable.position))
        .limit(1)
        .get()
      const position = (last?.position ?? -1) + 1

      db.insert(TeamTaskMetaTable)
        .values({
          task_session_id: session.id,
          team_id: input.teamID,
          status: "pending",
          priority: input.priority,
          position,
          claim_session_id: null,
          claim_expires_at: null,
          claim_updated_at: null,
          time_created: now,
          time_updated: now,
        })
        .run()
      const row = db.select().from(TeamTaskMetaTable).where(eq(TeamTaskMetaTable.task_session_id, session.id)).get()
      if (!row) throw new Error("task meta insert failed")
      return task(row)
    })

    Bus.publish(Event.TaskUpdated, { task: meta })
    return { task: meta, session }
  },
)

export const claimTask = fn(
  z.object({
    taskSessionID: Identifier.schema("session"),
    claimerSessionID: Identifier.schema("session"),
    leaseMs: z
      .number()
      .int()
      .positive()
      .default(5 * 60_000),
  }),
  async (input) => {
    const now = Date.now()
    const expires = now + input.leaseMs

    const meta = Database.transaction((db) => {
      db.update(TeamTaskMetaTable)
        .set({
          status: "in_progress",
          claim_session_id: input.claimerSessionID,
          claim_expires_at: expires,
          claim_updated_at: now,
          time_updated: now,
        })
        .where(
          and(
            eq(TeamTaskMetaTable.task_session_id, input.taskSessionID),
            or(isNull(TeamTaskMetaTable.claim_expires_at), lt(TeamTaskMetaTable.claim_expires_at, now)),
            or(eq(TeamTaskMetaTable.status, "pending"), eq(TeamTaskMetaTable.status, "in_progress")),
          ),
        )
        .run()

      const row = db
        .select()
        .from(TeamTaskMetaTable)
        .where(eq(TeamTaskMetaTable.task_session_id, input.taskSessionID))
        .get()
      if (!row) throw new Error(`Task not found: ${input.taskSessionID}`)
      return task(row)
    })

    Bus.publish(Event.TaskUpdated, { task: meta })
    if (meta.claimSessionID !== input.claimerSessionID) throw new Error("task is already claimed")
    if ((meta.claimExpiresAt ?? 0) < now) throw new Error("task claim failed")
    return meta
  },
)
