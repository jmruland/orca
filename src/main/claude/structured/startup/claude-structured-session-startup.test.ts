import { describe, expect, it } from 'vitest'
import { ClaudeSlashCommandCatalog } from '../../command-catalog/claude-slash-command-catalog'
import type { ClaudeSession } from '../claude-structured-session-state'
import { createClaudeInitProof } from './claude-structured-init-proof'
import { openClaudeSession } from './claude-structured-session-startup'
import { applyClaudeMessageOptions } from '../launch/claude-structured-message-options'
import { claudeStructuredSessionOptionsFrom } from '../launch/claude-structured-session-options'

function testSession(setModel?: (model?: string) => Promise<void>): ClaudeSession {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only startup and model control state is exercised.
  return {
    connection: { setModel },
    options: new Map(),
    appliedInputOptions: new Map(),
    reportedOptions: {},
    confirmedOptions: new Set(),
    capabilities: [],
    commands: new ClaudeSlashCommandCatalog(),
    optionMutationSequence: 0,
    reportedModelMutation: 0
  } as unknown as ClaudeSession
}

it('keeps gateway IDs through live CLI listings, stale alias replay and a new pick', async () => {
  const sent: (string | undefined)[] = []
  const session = testSession(async (model) => {
    sent.push(model)
  })
  const cli = [{ value: 'fable', displayName: 'Fable' }]
  expect(claudeStructuredSessionOptionsFrom(session, cli).models.map((row) => row.id)).toEqual([
    'fable'
  ])
  session.endpointProfile = {
    id: '00000000-0000-4000-8000-000000000001',
    label: 'East',
    models: ['dummy.one', 'gateway/dummy-two'],
    defaultModel: 'gateway/dummy-two'
  }
  await applyClaudeMessageOptions(session, { model: 'fable' }, undefined)
  await applyClaudeMessageOptions(
    session,
    { model: 'orca:claude:00000000-0000-4000-8000-000000000001:dummy.one' },
    undefined
  )
  await expect(
    applyClaudeMessageOptions(
      session,
      { model: 'orca:claude:00000000-0000-4000-8000-000000000002:dummy.one' },
      undefined
    )
  ).rejects.toThrow(/different Claude/)
  await expect(
    applyClaudeMessageOptions(session, { model: 'orca:claude:native:sonnet' }, undefined)
  ).rejects.toThrow(/different Claude/)
  expect(sent).toEqual(['gateway/dummy-two', 'dummy.one'])
  for (const listing of [null, cli]) {
    const options = claudeStructuredSessionOptionsFrom(session, listing)
    expect(options.models.map((row) => row.id)).toEqual(['dummy.one', 'gateway/dummy-two'])
    expect(options.current.model).toBe('dummy.one')
    expect(options.models[0]?.label).toBe('East · dummy.one')
  }
})

describe('openClaudeSession', () => {
  it('fails the start when a refusal landed before the open installed onRefusal', async () => {
    const initProof = createClaudeInitProof()
    const session = testSession()
    const late: Error[] = []
    initProof.refuse()
    const opened = openClaudeSession({
      session,
      facts: Promise.resolve({
        init: null,
        initProof,
        initialization: {},
        resumesTranscript: false,
        requestTimeoutMs: undefined
      }),
      readSettings: () => new Promise(() => {}),
      isCurrent: () => true,
      diagnose: () => {},
      onLateRefusal: (error) => late.push(error),
      report: () => {}
    })
    await expect(opened).rejects.toThrow('claude provider session expected')
    expect(late.map((error) => error.message)).toEqual(['claude provider session expected'])
  })
})
