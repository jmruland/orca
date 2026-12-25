import { ENDPOINT_PROFILE_ID_PATTERN } from './endpoint-profile-types'

// Only the draft needs a compound choice. A running chat has a durable access binding.
const PREFIX = 'orca:claude:'

export function claudeModelChoice(profileId: string | null, model: string): string {
  return `${PREFIX}${profileId ?? 'native'}:${model}`
}

export function parseClaudeModelChoice(value?: string) {
  if (!value?.startsWith(PREFIX)) {
    return undefined
  }
  const split = value.indexOf(':', PREFIX.length)
  const access = value.slice(PREFIX.length, split)
  const model = value.slice(split + 1)
  if (
    split === -1 ||
    !model ||
    model.length > 256 ||
    (access !== 'native' && !ENDPOINT_PROFILE_ID_PATTERN.test(access))
  ) {
    return null
  }

  return { profileId: access === 'native' ? null : access, model }
}

export function readClaudeModelChoice(value?: string) {
  const choice = parseClaudeModelChoice(value)
  if (choice === null) {
    throw new Error('Invalid Claude endpoint selection.')
  }
  return choice
}
