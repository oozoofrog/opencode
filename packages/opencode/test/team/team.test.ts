import { describe, expect, test } from "bun:test"
import path from "path"
import { Instance } from "../../src/project/instance"
import { Session } from "../../src/session"
import { Team } from "../../src/team"
import { MessageV2 } from "../../src/session/message-v2"

const projectRoot = path.join(__dirname, "../..")

describe("team", () => {
  test("task claim is exclusive and mailbox delivery is idempotent", async () => {
    await Instance.provide({
      directory: projectRoot,
      fn: async () => {
        const hub = await Session.create({})
        const member = await Session.create({})
        const other = await Session.create({})

        const team = await Team.create({ hubSessionID: hub.id, name: "test" })
        await Team.addMember({ teamID: team.id, sessionID: member.id, role: "member" })
        await Team.addMember({ teamID: team.id, sessionID: other.id, role: "member" })

        const created = await Team.createTask({ teamID: team.id, content: "Investigate docs", priority: "high" })

        const claimed = await Team.claimTask({
          taskSessionID: created.session.id,
          claimerSessionID: member.id,
          leaseMs: 60_000,
        })
        expect(claimed.claimSessionID).toBe(member.id)

        await expect(
          Team.claimTask({
            taskSessionID: created.session.id,
            claimerSessionID: other.id,
            leaseMs: 60_000,
          }),
        ).rejects.toThrow()

        const sent = await Team.sendMail({
          teamID: team.id,
          fromSessionID: hub.id,
          toSessionID: member.id,
          content: "hello",
        })
        expect(sent.recipients.length).toBe(1)
        const delivered1 = sent.recipients[0].deliveredMessageID

        const countBefore = await (async () => {
          let count = 0
          for await (const msg of MessageV2.stream(member.id)) {
            if (msg.info.role !== "user") continue
            const text = msg.parts
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n")
            if (text.includes("[Team mail]")) count++
          }
          return count
        })()

        const delivered2 = await Team.deliverMail({
          teamID: team.id,
          mailMessageID: sent.mailMessageID,
          recipientSessionID: member.id,
          content: "hello",
        })
        expect(delivered2).toBe(delivered1)

        const countAfter = await (async () => {
          let count = 0
          for await (const msg of MessageV2.stream(member.id)) {
            if (msg.info.role !== "user") continue
            const text = msg.parts
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n")
            if (text.includes("[Team mail]")) count++
          }
          return count
        })()

        expect(countAfter).toBe(countBefore)

        await Session.remove(other.id)
        await Session.remove(member.id)
        await Session.remove(hub.id)
      },
    })
  })
})
