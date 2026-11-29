import { onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue'
import { effect, getValue, peekValue, type Signal } from '@a2ui/web_core'

// Bridges a web_core signal into a Vue ref. `source` may return a different
// signal over time (for example when a node is replaced under the same
// instanceId); the subscription follows it.
//
// On the server there is no update to wait for, so it reads the value once
// and does not subscribe (an SSR render never runs scope disposal).
export function useSignal<T>(source: () => Signal<T> | undefined): Readonly<ShallowRef<T | undefined>> {
  const state = shallowRef<T | undefined>()

  if (import.meta.server) {
    const signal = source()
    state.value = signal ? peekValue(signal) : undefined
    return state
  }

  let stop: (() => void) | undefined
  const stopWatch = watch(source, (signal) => {
    stop?.()
    stop = undefined
    if (!signal) {
      state.value = undefined
      return
    }
    stop = effect(() => {
      state.value = getValue(signal)
    })
  }, { immediate: true, flush: 'sync' })

  onScopeDispose(() => {
    stopWatch()
    stop?.()
  })
  return state
}
