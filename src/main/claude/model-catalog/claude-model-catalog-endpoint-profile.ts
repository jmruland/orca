import { createHash } from 'node:crypto'
import { endpointModelRows } from './claude-endpoint-models'
import type { AgentSessionModelCatalogResult } from '../../../shared/agent-session/agent-session-wire'
import type { EndpointProfileLaunchSettings } from '../../endpoint-profiles/endpoint-profile-launch-env'
import { readEndpointProfiles } from '../../endpoint-profiles/endpoint-profile-store'
import { endpointProfileSupportsAgent } from '../../../shared/endpoint-profiles/endpoint-profile-types'
import { claudeModelChoice } from '../../../shared/endpoint-profiles/claude-model-choice'
import { claudeFallbackModelOptions } from '../structured/launch/claude-structured-session-options'
import { readEndpointProfileSessionBinding } from '../../endpoint-profiles/endpoint-profile-session-binding'
import type { AgentSessionAccountKind } from '../../../shared/agent-session/failures/agent-session-availability'
import { readClaudeCatalogObservation } from './claude-model-catalog-observation'
import type { AgentModelCatalogSuccess } from '../../native-chat/agent-model-catalog/agent-model-catalog-entry'

/** The endpoint profile a Claude listing runs on: the env the CLI is launched with, and what the picker offers. */
export type ClaudeCatalogEndpointProfile = {
  id: string
  env: Record<string, string>
  models: readonly string[]
  defaultModel?: string
}

/** Tested models belong to the endpoint, not the CLI/account cache shared by unrelated chats. */
export async function readClaudeEndpointCatalog(
  settings: EndpointProfileLaunchSettings | undefined,
  sessionId?: string,
  snapshot?: () => AgentSessionModelCatalogResult
): Promise<AgentSessionModelCatalogResult | undefined> {
  const binding = sessionId ? await readEndpointProfileSessionBinding(sessionId) : undefined
  const profiles = (await readEndpointProfiles()).filter(
    (p) => endpointProfileSupportsAgent(p, 'claude') && (!binding?.unattended || p.allowAutomations)
  )
  const active = binding ? binding.profileId : settings?.activeEndpointProfileIds?.claude
  if (active && !profiles.some((p) => p.id === active)) {
    throw new Error('The selected Claude endpoint is unavailable.')
  }
  if (!profiles.length) {
    return undefined
  }
  const cached = snapshot?.()
  const native =
    cached && cached.origin !== 'unknown' && cached.models.length
      ? cached.models
      : claudeFallbackModelOptions()
  const normalDefault = native.find((row) => row.isDefault) ?? native[0]
  const models = binding?.profileId
    ? []
    : native.map((row) => ({
        ...row,
        id: binding ? row.id : claudeModelChoice(null, row.id),
        label: `Claude · ${row.label}`,
        isDefault: !active && row === normalDefault
      }))
  for (const profile of profiles) {
    if (binding && profile.id !== binding.profileId) {
      continue
    }
    const rows = profile.models?.length
      ? endpointModelRows({ models: profile.models, defaultModel: profile.defaultModel })
      : claudeFallbackModelOptions()
    const label =
      profiles.some((other) => other.id !== profile.id && other.label === profile.label) ||
      profile.label === 'Claude'
        ? `${profile.label} (${profile.id.slice(0, 8)})`
        : profile.label
    for (const row of rows) {
      models.push({
        ...row,
        id: binding ? row.id : claudeModelChoice(profile.id, row.id),
        label: `${label} · ${row.label}`,
        isDefault: active === profile.id && row.isDefault
      })
    }
  }
  return {
    origin: 'probe',
    fetchedAt: Date.now(),
    models,
    endpointModelsOnly: true,
    listingNamesConfiguredModel: true,
    defaultHoldsInEveryWorkspace: true
  }
}

/** A different profile, model list or default is a different listing. */
export function endpointCatalogInputStamp(
  stamp: string | undefined,
  endpoint: ClaudeCatalogEndpointProfile | undefined
): string | undefined {
  if (!stamp || !endpoint) {
    return stamp
  }
  return createHash('sha256')
    .update(JSON.stringify([stamp, endpoint.id, endpoint.models, endpoint.defaultModel ?? null]))
    .digest('hex')
}

/** A third-party endpoint serves its own models, so the picker offers the profile's tested ones instead of Anthropic's aliases. A profile with no tested models keeps the CLI's listing. */
export function withEndpointProfileModels(
  observation: AgentModelCatalogSuccess,
  endpoint: ClaudeCatalogEndpointProfile | undefined
): AgentModelCatalogSuccess {
  if (!endpoint || endpoint.models.length === 0) {
    return observation
  }
  const { unavailable: _unavailable, fastModeSupport: _fast, ...rest } = observation
  return {
    ...rest,
    models: endpointModelRows(endpoint),
    // The profile's models are all the endpoint serves.
    complete: true
  }
}

/** Reads what the CLI reported, with the endpoint profile's models offered in its place. */
export function endpointCatalogReader(
  env: Readonly<Record<string, string>>,
  account: AgentSessionAccountKind,
  endpoint: ClaudeCatalogEndpointProfile | undefined
): (replies: ReadonlyMap<string, unknown>) => AgentModelCatalogSuccess {
  return (replies) =>
    withEndpointProfileModels(readClaudeCatalogObservation(replies, env, account), endpoint)
}
