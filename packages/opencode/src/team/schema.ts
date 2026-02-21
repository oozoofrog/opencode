import { BusEvent } from "@/bus/bus-event"
import { Identifier } from "@/id/id"
import z from "zod"
import { TeamMemberTable, TeamTable, TeamTaskMetaTable } from "./team.sql"

export const Info = z
  .object({
    id: Identifier.schema("team"),
    projectID: z.string(),
    hubSessionID: Identifier.schema("session"),
    name: z.string().optional(),
    time: z.object({
      created: z.number(),
      updated: z.number(),
    }),
  })
  .meta({ ref: "Team" })
export type Info = z.infer<typeof Info>

export const Member = z
  .object({
    teamID: Identifier.schema("team"),
    sessionID: Identifier.schema("session"),
    role: z.string(),
    agent: z.string().optional(),
    time: z.object({
      created: z.number(),
      updated: z.number(),
    }),
  })
  .meta({ ref: "TeamMember" })
export type Member = z.infer<typeof Member>

export const Task = z
  .object({
    taskSessionID: Identifier.schema("session"),
    teamID: Identifier.schema("team"),
    status: z.string(),
    priority: z.string(),
    position: z.number().int().min(0),
    claimSessionID: Identifier.schema("session").optional(),
    claimExpiresAt: z.number().optional(),
    claimUpdatedAt: z.number().optional(),
    time: z.object({
      created: z.number(),
      updated: z.number(),
    }),
  })
  .meta({ ref: "TeamTask" })
export type Task = z.infer<typeof Task>

export const Event = {
  Created: BusEvent.define("team.created", z.object({ info: Info })),
  Updated: BusEvent.define("team.updated", z.object({ info: Info })),
  MemberUpdated: BusEvent.define("team.member.updated", z.object({ member: Member })),
  TaskUpdated: BusEvent.define("team.task.updated", z.object({ task: Task })),
}

export function team(row: typeof TeamTable.$inferSelect): Info {
  return {
    id: row.id,
    projectID: row.project_id,
    hubSessionID: row.hub_session_id,
    name: row.name ?? undefined,
    time: {
      created: row.time_created,
      updated: row.time_updated,
    },
  }
}

export function member(row: typeof TeamMemberTable.$inferSelect): Member {
  return {
    teamID: row.team_id,
    sessionID: row.session_id,
    role: row.role,
    agent: row.agent ?? undefined,
    time: {
      created: row.time_created,
      updated: row.time_updated,
    },
  }
}

export function task(row: typeof TeamTaskMetaTable.$inferSelect): Task {
  return {
    taskSessionID: row.task_session_id,
    teamID: row.team_id,
    status: row.status,
    priority: row.priority,
    position: row.position,
    claimSessionID: row.claim_session_id ?? undefined,
    claimExpiresAt: row.claim_expires_at ?? undefined,
    claimUpdatedAt: row.claim_updated_at ?? undefined,
    time: {
      created: row.time_created,
      updated: row.time_updated,
    },
  }
}
