/**
 * Joins concurrent work on the same key: the first caller (the leader) runs
 * it, the others wait for its result. Used so that visitors arriving
 * together with the same brief cost one composition, not one each. Per
 * server instance; the key is forgotten as soon as the work lands.
 */
export interface SingleFlight {
  run: <T>(key: string, work: () => Promise<T>) => { shared: boolean, result: Promise<T> }
}

export function createSingleFlight(): SingleFlight {
  const flights = new Map<string, Promise<unknown>>()
  return {
    run<T>(key: string, work: () => Promise<T>) {
      const current = flights.get(key)
      if (current) return { shared: true, result: current as Promise<T> }
      const result = work().finally(() => flights.delete(key))
      flights.set(key, result)
      return { shared: false, result }
    }
  }
}
