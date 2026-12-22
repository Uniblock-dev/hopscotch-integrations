// Adds Hopscotch as a model provider. Jan runs chat completions against the
// provider's baseUrl itself (see the manifest in package.json), with the key
// from the `apiKey` secret setting. This bundle only answers which models
// exist and what each one can do.
//
// Only types come from @janhq/extension-api: the bundle must import nothing
// at runtime, and everything goes through `ctx`.
import type {
  ExtensionContext,
  HttpApi,
  ModelCapability,
  ProviderModel,
} from '@janhq/extension-api'

export const PROVIDER_ID = 'hopscotch'
export const BASE_URL = 'https://api.hopscotchlabs.ai/v1'

interface HopscotchModel {
  id?: unknown
  uniblock?: {
    display_name?: unknown
    endpoint_families?: unknown
    modalities_in?: unknown
    capabilities?: { tools?: unknown; vision?: unknown }
  }
}

/**
 * Maps one entry of GET /v1/models to a Jan model, or undefined when it is
 * not a chat model (image, speech and embedding models are listed too).
 */
export function toProviderModel(entry: HopscotchModel): ProviderModel | undefined {
  if (typeof entry.id !== 'string' || entry.id === '') return undefined
  const meta = entry.uniblock
  const families = Array.isArray(meta?.endpoint_families)
    ? meta.endpoint_families
    : undefined
  if (families && !families.includes('chat_completions')) return undefined

  const capabilities: ModelCapability[] = ['completion']
  if (meta?.capabilities?.tools !== 'no') capabilities.push('tools')
  const inputs = Array.isArray(meta?.modalities_in) ? meta.modalities_in : []
  if (meta?.capabilities?.vision === 'yes' || inputs.includes('image'))
    capabilities.push('vision')

  const model: ProviderModel = { id: entry.id, capabilities }
  if (typeof meta?.display_name === 'string' && meta.display_name !== '')
    model.displayName = meta.display_name
  return model
}

/** Fetches and maps the live model list. Throws on a non-2xx reply. */
export async function listHopscotchModels(
  http: HttpApi,
  apiKey: string | undefined
): Promise<ProviderModel[]> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`
  const response = await http.fetch(`${BASE_URL}/models`, { headers })
  if (response.status < 200 || response.status >= 300)
    throw new Error(`Hopscotch /models returned HTTP ${response.status}`)
  const parsed = JSON.parse(response.body) as { data?: unknown }
  if (!Array.isArray(parsed.data))
    throw new Error('Hopscotch /models returned no data array')
  const models: ProviderModel[] = []
  for (const entry of parsed.data) {
    if (typeof entry !== 'object' || entry === null) continue
    const model = toProviderModel(entry as HopscotchModel)
    if (model) models.push(model)
  }
  return models
}

export async function activate(ctx: ExtensionContext): Promise<void> {
  ctx.subscriptions.add(
    ctx.providers.registerProvider(PROVIDER_ID, {
      listModels: async () => {
        const key = await ctx.settings.get<string>('apiKey')
        return listHopscotchModels(ctx.http, key?.trim() || undefined)
      },
    })
  )
}

export function deactivate(): void {
  // Everything lives in ctx.subscriptions, which the host disposes.
}
