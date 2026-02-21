import * as schema from "./schema"
import * as service from "./service"
import * as mail from "./mail"

export namespace Team {
  export const Info = schema.Info
  export type Info = schema.Info

  export const Member = schema.Member
  export type Member = schema.Member

  export const Task = schema.Task
  export type Task = schema.Task

  export const Event = schema.Event

  export const create = service.create
  export const get = service.get
  export const getBySession = service.getBySession
  export const members = service.members
  export const addMember = service.addMember
  export const tasks = service.tasks
  export const createTask = service.createTask
  export const claimTask = service.claimTask

  export const sendMail = mail.sendMail
  export const deliverMail = mail.deliverMail
}
