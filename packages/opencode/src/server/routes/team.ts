import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import z from "zod"
import { lazy } from "../../util/lazy"
import { errors } from "../error"
import { Team } from "../../team"
import { Session } from "../../session"

export const TeamRoutes = lazy(() =>
  new Hono()
    .post(
      "/",
      describeRoute({
        summary: "Create team",
        description: "Create a new agent team anchored to a hub session.",
        operationId: "team.create",
        responses: {
          200: {
            description: "Team info",
            content: {
              "application/json": {
                schema: resolver(Team.Info),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "json",
        z.object({
          hubSessionID: z.string(),
          name: z.string().optional(),
        }),
      ),
      async (c) => {
        const body = c.req.valid("json")
        const team = await Team.create({ hubSessionID: body.hubSessionID, name: body.name })
        return c.json(team)
      },
    )
    .get(
      "/:teamID",
      describeRoute({
        summary: "Get team",
        description: "Get an agent team by ID.",
        operationId: "team.get",
        responses: {
          200: {
            description: "Team info",
            content: {
              "application/json": {
                schema: resolver(Team.Info),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const team = await Team.get(teamID)
        return c.json(team)
      },
    )
    .get(
      "/:teamID/members",
      describeRoute({
        summary: "List members",
        description: "List team members.",
        operationId: "team.members",
        responses: {
          200: {
            description: "Members",
            content: {
              "application/json": {
                schema: resolver(Team.Member.array()),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const members = await Team.members(teamID)
        return c.json(members)
      },
    )
    .post(
      "/:teamID/members",
      describeRoute({
        summary: "Add member",
        description: "Add a session as a team member.",
        operationId: "team.member.add",
        responses: {
          200: {
            description: "OK",
            content: {
              "application/json": {
                schema: resolver(z.boolean()),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      validator(
        "json",
        z.object({
          sessionID: z.string(),
          role: z.string().optional(),
          agent: z.string().optional(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const body = c.req.valid("json")
        const ok = await Team.addMember({
          teamID,
          sessionID: body.sessionID,
          role: body.role ?? "member",
          agent: body.agent,
        })
        return c.json(ok)
      },
    )
    .get(
      "/:teamID/tasks",
      describeRoute({
        summary: "List tasks",
        description: "List team tasks metadata.",
        operationId: "team.tasks",
        responses: {
          200: {
            description: "Tasks",
            content: {
              "application/json": {
                schema: resolver(Team.Task.array()),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const tasks = await Team.tasks(teamID)
        return c.json(tasks)
      },
    )
    .post(
      "/:teamID/tasks",
      describeRoute({
        summary: "Create task",
        description: "Create a new team task as a child session of the hub.",
        operationId: "team.task.create",
        responses: {
          200: {
            description: "Task meta",
            content: {
              "application/json": {
                schema: resolver(z.object({ task: Team.Task, session: Session.Info })),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      validator(
        "json",
        z.object({
          content: z.string(),
          priority: z.string().optional(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const body = c.req.valid("json")
        const created = await Team.createTask({
          teamID,
          content: body.content,
          priority: body.priority ?? "medium",
        })
        return c.json(created)
      },
    )
    .post(
      "/task/:taskSessionID/claim",
      describeRoute({
        summary: "Claim task",
        description: "Claim a team task with a lease.",
        operationId: "team.task.claim",
        responses: {
          200: {
            description: "Task meta",
            content: {
              "application/json": {
                schema: resolver(Team.Task),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          taskSessionID: z.string(),
        }),
      ),
      validator(
        "json",
        z.object({
          claimerSessionID: z.string(),
          leaseMs: z.number().int().positive().optional(),
        }),
      ),
      async (c) => {
        const taskSessionID = c.req.valid("param").taskSessionID
        const body = c.req.valid("json")
        const task = await Team.claimTask({
          taskSessionID,
          claimerSessionID: body.claimerSessionID,
          leaseMs: body.leaseMs ?? 5 * 60_000,
        })
        return c.json(task)
      },
    )
    .post(
      "/:teamID/mail",
      describeRoute({
        summary: "Send mail",
        description: "Send a mailbox message to a team member or broadcast to all members.",
        operationId: "team.mail.send",
        responses: {
          200: {
            description: "Delivery results",
            content: {
              "application/json": {
                schema: resolver(
                  z.object({
                    mailMessageID: z.string(),
                    recipients: z.array(
                      z.object({
                        sessionID: z.string(),
                        deliveredMessageID: z.string(),
                      }),
                    ),
                  }),
                ),
              },
            },
          },
          ...errors(400, 404),
        },
      }),
      validator(
        "param",
        z.object({
          teamID: z.string(),
        }),
      ),
      validator(
        "json",
        z.object({
          fromSessionID: z.string().optional(),
          toSessionID: z.string().optional(),
          content: z.string(),
        }),
      ),
      async (c) => {
        const teamID = c.req.valid("param").teamID
        const body = c.req.valid("json")
        const result = await Team.sendMail({
          teamID,
          fromSessionID: body.fromSessionID,
          toSessionID: body.toSessionID,
          content: body.content,
        })
        return c.json(result)
      },
    ),
)
