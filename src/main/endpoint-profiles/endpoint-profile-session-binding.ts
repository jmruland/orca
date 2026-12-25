import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { isPlainObject } from '../agent-hooks/installation/configuration/hooks-json-read'
import { isENOENT } from '../filesystem/local-file-io/filesystem-path-containment'
import { withFileTransactionLock } from '../filesystem/file-transaction-lock'

/** What a chat's first launch settled: the endpoint profile it runs on (null: its own configuration) and whether it was unattended. Later launches reuse it, so a later selection never moves an existing chat. The profile id is not a secret. */
export type EndpointProfileSessionBinding = { profileId: string | null; unattended: boolean }

type Bindings = Record<string, EndpointProfileSessionBinding>

function bindingsFile(): string {
  return join(getAppEnvironment().getPath('userData'), 'endpoint-profile-session-bindings.json')
}

async function load(): Promise<Bindings> {
  const bindings: Bindings = {}
  try {
    const parsed: unknown = JSON.parse(await readFile(bindingsFile(), 'utf8'))
    if (!isPlainObject(parsed)) {
      throw new Error('Invalid endpoint bindings')
    }
    for (const [key, value] of Object.entries(parsed)) {
      if (isPlainObject(value) && typeof value.unattended === 'boolean') {
        const { profileId } = value
        if (profileId === null || typeof profileId === 'string') {
          bindings[key] = { profileId, unattended: value.unattended }
          continue
        }
      }
      throw new Error('Invalid endpoint binding')
    }
  } catch (error) {
    if (!isENOENT(error)) {
      throw new Error('Could not read chat endpoint bindings.')
    }
  }
  return bindings
}

async function persist(bindings: Bindings): Promise<void> {
  const file = bindingsFile()
  const temporary = `${file}.${randomUUID()}.tmp`
  await mkdir(join(file, '..'), { recursive: true })
  await writeFile(temporary, JSON.stringify(bindings), { mode: 0o600 })
  await rename(temporary, file)
}

/** Looking at a picker must not bind a chat before its first launch. */
export async function readEndpointProfileSessionBinding(sessionId: string) {
  const bindings = await load()
  return Object.hasOwn(bindings, sessionId) ? bindings[sessionId] : undefined
}

/** Do not start a child until its access is durably bound, including across simultaneous launches. */
export async function bindEndpointProfileSession(
  sessionId: string,
  first: () => EndpointProfileSessionBinding
): Promise<EndpointProfileSessionBinding> {
  return withFileTransactionLock(bindingsFile(), async () => {
    const bindings = await load()
    if (Object.hasOwn(bindings, sessionId)) {
      return bindings[sessionId]!
    }
    const made = first()
    await persist({ ...bindings, [sessionId]: made })
    return made
  })
}
