/**
 * Forwards the page's `?persona=` to demo API calls: `useFetch` does not pass
 * the page query on, so without this the persona cookie would win.
 */
export function usePersonaQuery() {
  const route = useRoute()
  return computed(() => typeof route.query.persona === 'string' ? { persona: route.query.persona } : {})
}
