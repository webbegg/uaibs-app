import { describe, expect, it } from 'vitest'
import { z as z4 } from 'zod'
import { Catalog, DynamicStringSchema, spec, type ComponentApi } from '@a2ui/web_core/v1_0'
import { MessageProcessor } from '@a2ui/web_core'
import { z as z3 } from '@uai/a2ui-catalog/zod'

// web_core reads Zod 3 internals (`_def.typeName`), so A2UI catalog schemas
// are built with Zod 3. The rest of the app uses Zod 4. The two must coexist
// without a Zod object ever crossing between them.

const ProbeApi = {
  name: 'Probe',
  schema: spec(
    z3.object({
      text: DynamicStringSchema.describe('REF:#/$defs/DynamicString|Text to show.')
    }).describe('Test-only component.').strict(),
    { mixins: [], required: ['text'] }
  )
} satisfies ComponentApi

const catalog = new Catalog('urn:uaibs:test:probe', '1.0', [ProbeApi], [])

describe('Zod 3 (A2UI catalogs) and Zod 4 (app) coexistence', () => {
  it('uses different Zod majors on each side', () => {
    expect((z3.object({}) as unknown as { _def: { typeName: string } })._def.typeName).toBe('ZodObject')
    expect('_zod' in z4.object({})).toBe(true)
  })

  it('builds and serializes a web_core catalog from Zod 3 schemas', () => {
    const json = catalog.toJson() as { catalogId: string, components: Record<string, { properties: Record<string, unknown> }> }
    expect(json.catalogId).toBe('urn:uaibs:test:probe')
    expect(json.components.Probe?.properties).toHaveProperty('text')
    expect(ProbeApi.schema.safeParse({ text: { '@path': '/t' } }).success).toBe(true)
    expect(ProbeApi.schema.safeParse({}).success).toBe(false)
  })

  it('still converts Zod 4 schemas to JSON Schema for app code', () => {
    expect(z4.toJSONSchema(z4.object({ a: z4.string() }))).toMatchObject({ type: 'object', required: ['a'] })
  })

  it('processes a v1.0 surface that uses the Zod 3 catalog', () => {
    const processor = new MessageProcessor([catalog])
    processor.processMessages([{
      version: '1.0',
      createSurface: {
        surfaceId: 'probe',
        catalogId: 'urn:uaibs:test:probe',
        components: [{ id: 'root', component: 'Probe', text: { '@path': '/t' } }],
        dataModel: { t: 'hello' }
      }
    }] as never)
    const surface = processor.getSurface('probe')
    expect(surface).toBeDefined()
    expect(surface!.dataModel.get('/t')).toBe('hello')
  })
})
