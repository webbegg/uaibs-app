// A2UI Vue adapter over @a2ui/web_core.
// Follows _references/a2ui/blueprints/modules/a2ui_framework_adapter.blueprint.md.
export { A2uiSurface } from './surface/A2uiSurface'
export { A2uiSurfaceKey, type A2uiFallbacks, type A2uiPendingInfo, type A2uiErrorInfo, type A2uiSurfaceContext } from './surface/context'
export { NodeView } from './nodes/NodeView'
export { useSignal } from './binding/use-signal'
export { toViewProps, type ViewProps } from './binding/view-props'
export {
  createVueComponent,
  isVueComponentImplementation,
  type A2uiComponentProps,
  type A11yAttrs,
  type BuildChild,
  type VueComponentImplementation
} from './catalog/types'
