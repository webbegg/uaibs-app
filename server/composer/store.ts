/**
 * The part of a Nitro storage (`useStorage('composer')`, e.g. Redis) the
 * composer needs to share its page cache and rate limit between server
 * instances. `ttl` is in seconds; stores that cannot expire keys ignore it,
 * so values carry their own expiry too.
 */
export interface KeyValueStore {
  getItem: <T = unknown>(key: string) => Promise<T | null>
  setItem: (key: string, value: unknown, opts?: { ttl?: number }) => Promise<void>
}
