import type { InjectionKey, VNodeChild } from 'vue'
import type { SurfaceModel } from '@a2ui/web_core'

export interface A2uiPendingInfo {
  /** The id of the component that has not arrived. */
  componentId: string
  /** Type of the parent component. Absent for the root. */
  parentComponentType?: string
}

export interface A2uiErrorInfo extends A2uiPendingInfo {
  error: {
    /** 'unknown-type' | 'cyclic' | 'unsupported-implementation' | later kinds. */
    type: string
    /** The declared type, for 'unknown-type'. */
    componentType?: string
  }
}

/** Optional UI for nodes that can't render yet, or at all. Returning null renders nothing. */
export interface A2uiFallbacks {
  pending?: (info: A2uiPendingInfo) => VNodeChild
  error?: (info: A2uiErrorInfo) => VNodeChild
}

export interface A2uiSurfaceContext {
  readonly surface: SurfaceModel
  readonly fallbacks: A2uiFallbacks | undefined
}

export const A2uiSurfaceKey: InjectionKey<A2uiSurfaceContext> = Symbol('a2ui-surface')
