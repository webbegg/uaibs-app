import { defineComponent, h, provide, shallowRef, watch, type PropType } from 'vue'
import { NodeResolver, type SurfaceModel } from '@a2ui/web_core'
import { useSignal } from '../binding/use-signal'
import { NodeView } from '../nodes/NodeView'
import { A2uiSurfaceKey, type A2uiFallbacks } from './context'

/**
 * Root of an A2UI surface. Takes the web_core SurfaceModel (fed by a
 * MessageProcessor elsewhere) and renders its node tree. It does not process
 * messages or talk to the agent.
 */
export const A2uiSurface = defineComponent({
  name: 'A2uiSurface',
  props: {
    surface: { type: Object as PropType<SurfaceModel>, required: true },
    fallbacks: { type: Object as PropType<A2uiFallbacks>, default: undefined }
  },
  setup(props) {
    const resolver = shallowRef<NodeResolver>()

    // One resolver per surface identity; the old one is disposed on change
    // and on unmount (watcher cleanup runs when the scope stops).
    watch(() => props.surface, (surface, _old, onCleanup) => {
      const next = new NodeResolver(surface, surface.defaultCatalog)
      resolver.value = next
      onCleanup(() => next.dispose())
    }, { immediate: true, flush: 'sync' })

    const root = useSignal(() => resolver.value?.rootNode)

    provide(A2uiSurfaceKey, {
      get surface() {
        return props.surface
      },
      get fallbacks() {
        return props.fallbacks
      }
    })

    return () => root.value
      ? h(NodeView, { key: root.value.instanceId, node: root.value })
      : (props.fallbacks?.pending?.({ componentId: 'root' }) ?? null)
  }
})
