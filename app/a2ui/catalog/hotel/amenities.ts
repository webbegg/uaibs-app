// Room amenity keys (mock data) → icon and label in the visitor language.
// Unknown keys fall back to a humanized key and a generic icon.
import { humanize } from './meta'

type Lang = 'en' | 'es' | 'de' | 'fr'

const AMENITIES: Record<string, { icon: string } & Record<Lang, string>> = {
  'air-conditioning': { icon: 'i-lucide-snowflake', en: 'Air conditioning', es: 'Aire acondicionado', de: 'Klimaanlage', fr: 'Climatisation' },
  'wifi': { icon: 'i-lucide-wifi', en: 'Free Wi-Fi', es: 'Wi-Fi gratis', de: 'Kostenloses WLAN', fr: 'Wi-Fi gratuit' },
  'terrace': { icon: 'i-lucide-sun', en: 'Terrace', es: 'Terraza', de: 'Terrasse', fr: 'Terrasse' },
  'private-terrace': { icon: 'i-lucide-sun', en: 'Private terrace', es: 'Terraza privada', de: 'Private Terrasse', fr: 'Terrasse privée' },
  'balcony': { icon: 'i-lucide-panels-top-left', en: 'Balcony', es: 'Balcón', de: 'Balkon', fr: 'Balcon' },
  'safe': { icon: 'i-lucide-lock', en: 'Safe', es: 'Caja fuerte', de: 'Safe', fr: 'Coffre-fort' },
  'minibar': { icon: 'i-lucide-wine', en: 'Minibar', es: 'Minibar', de: 'Minibar', fr: 'Minibar' },
  'hairdryer': { icon: 'i-lucide-wind', en: 'Hairdryer', es: 'Secador de pelo', de: 'Haartrockner', fr: 'Sèche-cheveux' },
  'two-bathrooms': { icon: 'i-lucide-bath', en: 'Two bathrooms', es: 'Dos baños', de: 'Zwei Badezimmer', fr: 'Deux salles de bain' },
  'kitchenette': { icon: 'i-lucide-cooking-pot', en: 'Kitchenette', es: 'Cocina americana', de: 'Kochnische', fr: 'Kitchenette' },
  'cots': { icon: 'i-lucide-baby', en: 'Baby cot on request', es: 'Cuna bajo petición', de: 'Babybett auf Anfrage', fr: 'Lit bébé sur demande' },
  'smart-tv': { icon: 'i-lucide-tv', en: 'Smart TV', es: 'Smart TV', de: 'Smart-TV', fr: 'Smart TV' },
  'pool-access': { icon: 'i-lucide-waves', en: 'Direct pool access', es: 'Acceso directo a la piscina', de: 'Direkter Poolzugang', fr: 'Accès direct à la piscine' },
  'desk': { icon: 'i-lucide-laptop', en: 'Work desk', es: 'Escritorio', de: 'Schreibtisch', fr: 'Bureau' },
  'coffee-machine': { icon: 'i-lucide-coffee', en: 'Coffee machine', es: 'Cafetera', de: 'Kaffeemaschine', fr: 'Machine à café' },
  'soundproofing': { icon: 'i-lucide-volume-x', en: 'Soundproofed', es: 'Insonorizada', de: 'Schallisoliert', fr: 'Insonorisée' },
  'lounge-access': { icon: 'i-lucide-armchair', en: 'Lounge access', es: 'Acceso al lounge', de: 'Lounge-Zugang', fr: 'Accès au salon' },
  'bathrobe': { icon: 'i-lucide-shirt', en: 'Bathrobe and slippers', es: 'Albornoz y zapatillas', de: 'Bademantel und Hausschuhe', fr: 'Peignoir et chaussons' },
  'sea-view': { icon: 'i-lucide-waves', en: 'Sea view', es: 'Vistas al mar', de: 'Meerblick', fr: 'Vue sur la mer' },
  'hot-tub': { icon: 'i-lucide-droplets', en: 'Private hot tub', es: 'Jacuzzi privado', de: 'Privater Whirlpool', fr: 'Jacuzzi privé' },
  'patio-view': { icon: 'i-lucide-trees', en: 'Patio view', es: 'Vistas al patio', de: 'Blick auf den Innenhof', fr: 'Vue sur le patio' },
  'rooftop-view': { icon: 'i-lucide-building-2', en: 'Rooftop view', es: 'Vistas a los tejados', de: 'Blick über die Dächer', fr: 'Vue sur les toits' },
  'sofa-bed': { icon: 'i-lucide-sofa', en: 'Sofa bed', es: 'Sofá cama', de: 'Schlafsofa', fr: 'Canapé-lit' }
}

export function amenity(key: string, locale: string): { icon: string, label: string } {
  const lang = locale.slice(0, 2) as Lang
  const entry = Object.hasOwn(AMENITIES, key) ? AMENITIES[key]! : undefined
  if (!entry) return { icon: 'i-lucide-check', label: humanize(key) }
  return { icon: entry.icon, label: entry[Object.hasOwn(entry, lang) ? lang : 'en'] }
}
