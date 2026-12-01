// Demo only (/dev/agent-demo): a stand-in for the visitor's browser agent.
// It collects the tools the page registers, like a WebMCP browser would,
// and runs a fixed plan with them, one visible step at a time. No model:
// the demo is deterministic and needs no API key.
import { shallowRef, type ShallowRef } from 'vue'
import type { ModelContext, ModelContextTool } from '#webmcp/adapter'

/** A model context that keeps the registered tools, by snake_case name. */
export interface DemoModelContext extends ModelContext {
  tools: Readonly<ShallowRef<ReadonlyMap<string, ModelContextTool>>>
}

export function createDemoModelContext(): DemoModelContext {
  const tools = shallowRef<ReadonlyMap<string, ModelContextTool>>(new Map())
  return {
    tools,
    registerTool(tool, { signal } = {}) {
      tools.value = new Map(tools.value).set(tool.name, tool)
      signal?.addEventListener('abort', () => {
        if (tools.value.get(tool.name) !== tool) return
        const next = new Map(tools.value)
        next.delete(tool.name)
        tools.value = next
      }, { once: true })
    }
  }
}

export type StepStatus = 'pending' | 'running' | 'done' | 'failed'

export interface DemoStep {
  tool: string
  /** What the agent does, for the demo panel. */
  label: string
  status: StepStatus
  input?: Record<string, unknown>
  /** A short result or the error message. */
  detail?: string
}

interface Stay { checkIn: string, checkOut: string, adults: number, children: number[] }
interface Room { id: string, name: string, fromTotal?: { amount: number } }

/** What the steps learn and pass on. */
interface Memory { booking?: Stay, room?: Room }

interface Plan {
  tool: string
  label: string
  input: (memory: Memory) => Record<string, unknown>
  learn: (output: unknown, memory: Memory) => string
}

const stayOf = (memory: Memory) => {
  if (!memory.booking) throw new Error('the page shows no stay')
  return memory.booking
}
const choiceOf = (memory: Memory) => {
  if (!memory.room) throw new Error('no room is available for this stay')
  return { roomId: memory.room.id, booking: stayOf(memory) }
}

const PLAN: Plan[] = [
  {
    tool: 'get_page_context',
    label: 'Read the page',
    input: () => ({}),
    learn: (output, memory) => {
      memory.booking = (output as { booking?: Stay }).booking
      const b = memory.booking
      return b ? `${b.checkIn} → ${b.checkOut}, ${b.adults} adults` : 'no stay yet'
    }
  },
  {
    tool: 'search_availability',
    label: 'Search rooms for that stay',
    input: memory => ({ booking: stayOf(memory) }),
    learn: (output, memory) => {
      const rooms = ((output as { rooms?: Room[] }).rooms ?? []).filter(r => r.fromTotal)
      memory.room = rooms.reduce<Room | undefined>((best, r) => !best || r.fromTotal!.amount < best.fromTotal!.amount ? r : best, undefined)
      return `${rooms.length} rooms available${memory.room ? `, cheapest: ${memory.room.name}` : ''}`
    }
  },
  {
    tool: 'select_room',
    label: 'Pick the cheapest room',
    input: choiceOf,
    learn: output => `quote: ${(output as { quote?: { roomName?: string } }).quote?.roomName ?? '?'}`
  },
  {
    tool: 'start_booking',
    label: 'Ask the visitor to confirm the booking',
    input: choiceOf,
    learn: () => 'the visitor confirmed: checkout opens'
  }
]

const message = (err: unknown) => err instanceof Error ? err.message : String(err)

/**
 * Runs the plan against the page's tools. `next()` runs one step and
 * resolves true if there is more to do; it does nothing while a step runs,
 * after a failure, or at the end.
 */
export function createDemoAgent(mc: DemoModelContext) {
  const steps = shallowRef<DemoStep[]>(PLAN.map(p => ({ tool: p.tool, label: p.label, status: 'pending' })))
  const running = shallowRef(false)
  const memory: Memory = {}
  let at = 0

  const set = (i: number, patch: Partial<DemoStep>) => {
    steps.value = steps.value.map((s, j) => j === i ? { ...s, ...patch } : s)
  }

  async function next(): Promise<boolean> {
    if (running.value || at >= PLAN.length || steps.value.some(s => s.status === 'failed')) return false
    const i = at
    const plan = PLAN[i]!
    running.value = true
    try {
      const tool = mc.tools.value.get(plan.tool)
      if (!tool) throw new Error(`the page has no ${plan.tool} tool`)
      const input = plan.input(memory)
      set(i, { status: 'running', input })
      const detail = plan.learn(await tool.execute(input), memory)
      set(i, { status: 'done', detail })
      at++
      return at < PLAN.length
    } catch (err) {
      set(i, { status: 'failed', detail: message(err) })
      return false
    } finally {
      running.value = false
    }
  }

  return { steps, running, next }
}
