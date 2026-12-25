import { parseClaudeModelChoice } from '../../../endpoint-profiles/claude-model-choice'
import type { CatalogModel } from '../catalog-providers/agent-session-option-catalog-types'
import type { StructuredAgentSessionOptionState } from '../structured-agent-session-options'
import type { StructuredAgentSessionOptionRecord } from '../reconciliation/structured-agent-session-option-state'

/** A draft holds a routed choice. After binding the host lists only that access's raw IDs. */
export function claudeCatalogRecord(
  { record, endpointModelsOnly }: StructuredAgentSessionOptionState,
  models: readonly CatalogModel[]
): StructuredAgentSessionOptionRecord {
  const tracked = record.values.model
  if (
    !tracked ||
    typeof tracked.value !== 'string' ||
    models.some((row) => row.id === tracked.value)
  ) {
    return record
  }
  const choice = parseClaudeModelChoice(tracked.value)
  if (choice) {
    // Never reinterpret a removed draft choice as the current global default.
    return models.some((row) => row.id === choice.model)
      ? { ...record, values: { ...record.values, model: { ...tracked, value: choice.model } } }
      : record
  }
  const fallback = endpointModelsOnly && models.find((row) => row.isDefault)
  return fallback
    ? { ...record, values: { ...record.values, model: { value: fallback.id, source: 'default' } } }
    : record
}
