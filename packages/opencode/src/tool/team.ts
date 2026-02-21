import z from "zod"
import { Tool } from "./tool"
import { Team } from "../team"
import { Identifier } from "../id/id"

export const TeamCreateTool = Tool.define("team_create", {
  description: "Create an agent team anchored to the current session (hub).",
  parameters: z.object({
    name: z.string().optional().describe("Optional team name"),
  }),
  async execute(params, ctx) {
    const info = await Team.create({ hubSessionID: ctx.sessionID, name: params.name })
    return {
      title: "Team created",
      output: JSON.stringify(info, null, 2),
      metadata: {
        team: info,
      },
    }
  },
})

export const TeamAddMemberTool = Tool.define("team_add_member", {
  description: "Add a session as a member of a team.",
  parameters: z.object({
    teamID: Identifier.schema("team").describe("Team ID"),
    sessionID: Identifier.schema("session").describe("Session ID to add"),
    role: z.string().optional().describe("Member role (e.g. lead, member)"),
    agent: z.string().optional().describe("Optional agent label for this member"),
  }),
  async execute(params, _ctx) {
    const ok = await Team.addMember({
      teamID: params.teamID,
      sessionID: params.sessionID,
      role: params.role ?? "member",
      agent: params.agent,
    })
    return {
      title: "Member added",
      output: JSON.stringify(ok, null, 2),
      metadata: {
        ok,
      },
    }
  },
})

export const TeamTasksTool = Tool.define("team_tasks", {
  description: "List team tasks metadata.",
  parameters: z.object({
    teamID: Identifier.schema("team").describe("Team ID"),
  }),
  async execute(params) {
    const tasks = await Team.tasks(params.teamID)
    return {
      title: "Team tasks",
      output: JSON.stringify(tasks, null, 2),
      metadata: {
        tasks,
      },
    }
  },
})

export const TeamTaskCreateTool = Tool.define("team_task_create", {
  description: "Create a team task as a hub child session.",
  parameters: z.object({
    teamID: Identifier.schema("team").describe("Team ID"),
    content: z.string().describe("Task description"),
    priority: z.string().optional().describe("Priority: high, medium, low"),
  }),
  async execute(params) {
    const created = await Team.createTask({
      teamID: params.teamID,
      content: params.content,
      priority: params.priority ?? "medium",
    })
    return {
      title: "Task created",
      output: JSON.stringify(created, null, 2),
      metadata: created,
    }
  },
})

export const TeamTaskClaimTool = Tool.define("team_task_claim", {
  description: "Claim a team task with a lease (uses current session as claimer).",
  parameters: z.object({
    taskSessionID: Identifier.schema("session").describe("Task session ID"),
    leaseMs: z.number().int().positive().optional().describe("Lease duration in ms"),
  }),
  async execute(params, ctx) {
    const task = await Team.claimTask({
      taskSessionID: params.taskSessionID,
      claimerSessionID: ctx.sessionID,
      leaseMs: params.leaseMs ?? 5 * 60_000,
    })
    return {
      title: "Task claimed",
      output: JSON.stringify(task, null, 2),
      metadata: {
        task,
      },
    }
  },
})

export const TeamMailSendTool = Tool.define("team_mail_send", {
  description: "Send a mailbox message to a team member or broadcast.",
  parameters: z.object({
    teamID: Identifier.schema("team").describe("Team ID"),
    toSessionID: Identifier.schema("session").optional().describe("Optional recipient session ID"),
    content: z.string().describe("Message content"),
  }),
  async execute(params, ctx) {
    const result = await Team.sendMail({
      teamID: params.teamID,
      fromSessionID: ctx.sessionID,
      toSessionID: params.toSessionID,
      content: params.content,
    })
    return {
      title: "Mail sent",
      output: JSON.stringify(result, null, 2),
      metadata: result,
    }
  },
})
