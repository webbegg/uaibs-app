import { Catalog } from '@a2ui/web_core'
import { BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1'
import {
  BookingLayoutApi,
  BookingWidgetApi,
  ExperienceCardApi,
  ExperienceGridApi,
  HOTEL_BASIC_COMPONENTS,
  HOTEL_CATALOG_ID,
  HotelHeroApi,
  LocalInfoApi,
  OfferCardApi,
  OfferGridApi,
  PersonalizationNoticeApi,
  RateSummaryApi,
  ReviewHighlightsApi,
  RoomCardApi,
  RoomListApi,
  TrustBarApi
} from '@uai/a2ui-catalog'
import { createVueComponent } from '#a2ui/catalog/types'
import { nuxtUiBasicCatalog } from '#a2ui/catalog/basic'
import BookingLayout from './BookingLayout.vue'
import BookingWidget from './BookingWidget.vue'
import ExperienceCard from './ExperienceCard.vue'
import HotelHero from './HotelHero.vue'
import HotelSection from './HotelSection.vue'
import LocalInfo from './LocalInfo.vue'
import OfferCard from './OfferCard.vue'
import PersonalizationNotice from './PersonalizationNotice.vue'
import RateSummary from './RateSummary.vue'
import ReviewHighlights from './ReviewHighlights.vue'
import RoomCard from './RoomCard.vue'
import TrustBar from './TrustBar.vue'

/** The hotel catalog rendered with Nuxt UI: basic components + hotel components. */
export const hotelCatalog = new Catalog(
  HOTEL_CATALOG_ID,
  '1.0',
  [
    ...[...nuxtUiBasicCatalog.components.values()].filter(c => (HOTEL_BASIC_COMPONENTS as readonly string[]).includes(c.name)),
    createVueComponent(HotelHeroApi, HotelHero),
    createVueComponent(BookingWidgetApi, BookingWidget),
    createVueComponent(OfferCardApi, OfferCard),
    createVueComponent(RoomCardApi, RoomCard),
    createVueComponent(ExperienceCardApi, ExperienceCard),
    createVueComponent(OfferGridApi, HotelSection),
    createVueComponent(RoomListApi, HotelSection),
    createVueComponent(ExperienceGridApi, HotelSection),
    createVueComponent(ReviewHighlightsApi, ReviewHighlights),
    createVueComponent(TrustBarApi, TrustBar),
    createVueComponent(LocalInfoApi, LocalInfo),
    createVueComponent(PersonalizationNoticeApi, PersonalizationNotice),
    createVueComponent(RateSummaryApi, RateSummary),
    createVueComponent(BookingLayoutApi, BookingLayout)
  ],
  BASIC_FUNCTIONS
)
