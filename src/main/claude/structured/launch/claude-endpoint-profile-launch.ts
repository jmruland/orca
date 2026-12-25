import { readClaudeModelChoice } from '../../../../shared/endpoint-profiles/claude-model-choice'
import {
  chatEndpointProfileLaunch,
  type EndpointProfileLaunchSettings
} from '../../../endpoint-profiles/endpoint-profile-launch-env'

/** The selected endpoint profile wins over the account's sign-in for this launch; the account
 *  still names the config folder (history, settings, trust). The chat keeps the profile and
 *  automation flag of its first launch. */
export async function applyClaudeEndpointProfile(
  env: Record<string, string>,
  basis: {
    commandSettings(): EndpointProfileLaunchSettings | undefined
    record?: { options?: Readonly<Record<string, string>> }
  },
  tools: { botId: string | null },
  identity: { sessionId: string },
  model?: string
) {
  const launch = await chatEndpointProfileLaunch('claude', basis.commandSettings(), {
    bot: tools.botId !== null,
    selectedProfileId: readClaudeModelChoice(model ?? basis.record?.options?.model)?.profileId,
    sessionId: identity.sessionId,
    logger: { warn: (message) => console.warn(`[endpoint-profiles] ${message}`) }
  })
  Object.assign(env, launch.env)
  return launch.profile
}
