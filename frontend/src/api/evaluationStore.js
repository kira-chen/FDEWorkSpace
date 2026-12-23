import { createTable } from './mockPersist'

export const workspaceTable = createTable('evaluation-workspaces', 1, () => [])
export const taskTable = createTable('evaluation-tasks', 1, () => [])

export function ensureWorkspace(planId) {
  const existing = workspaceTable.alive().find((row) => row.planId === planId)
  return existing || workspaceTable.insert('EWS', { planId })
}
