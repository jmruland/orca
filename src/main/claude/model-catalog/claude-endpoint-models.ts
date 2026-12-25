import { readClaudeModelChoice } from '../../../shared/endpoint-profiles/claude-model-choice'

type ClaudeEndpointModels = { models: readonly string[]; defaultModel?: string; label?: string }

export function claudeLaunchModel(
  profile: (ClaudeEndpointModels & { id: string }) | undefined,
  requested?: string
) {
  const choice = readClaudeModelChoice(requested)
  if (choice) {
    if (choice.profileId !== (profile?.id ?? null)) {
      throw new Error('This chat uses a different Claude account. Start a new chat to switch.')
    }
    if (profile?.models.length && !profile.models.includes(choice.model)) {
      throw new Error('The selected model is no longer available on this endpoint.')
    }
    return choice.model
  }
  return profile?.models.length ? endpointModelId(profile, requested) : requested
}

/** A remembered Claude alias or a pick from a different gateway is not a valid endpoint ID. */
export function endpointModelId(profile: ClaudeEndpointModels, requested?: string) {
  if (requested && profile.models.includes(requested)) {
    return requested
  }
  return profile.defaultModel && profile.models.includes(profile.defaultModel)
    ? profile.defaultModel
    : profile.models[0]
}

export function endpointModelRows(profile: ClaudeEndpointModels) {
  const chosen = endpointModelId(profile)
  return profile.models.map((id) => ({
    id,
    label: profile.label ? `${profile.label} · ${id}` : id,
    isDefault: id === chosen,
    efforts: []
  }))
}
