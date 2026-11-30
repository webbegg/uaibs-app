/**
 * The legal entities of the mock hotel network (consent is per brand). Each
 * hotel's `brand` is typed against this list; a custom profile's consent
 * covers them all.
 */
export const NETWORK_BRANDS = ['UAI Resorts S.L.', 'UAI Urban Hotels S.A.'] as const

export type NetworkBrand = typeof NETWORK_BRANDS[number]
