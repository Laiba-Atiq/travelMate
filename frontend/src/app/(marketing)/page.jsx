import { LandingPage } from '@/components/landing/LandingPage'
import { fetchFeatures } from '@/features/landing/api/featureApi'
import { fetchFaqs } from '@/features/landing/api/faqApi'
import { fallbackFaqs, fallbackFeatures } from '@/lib/constants'

// Server component: fetches the feature cards and FAQ entries from Core
// Trip Service before the client component ever mounts, same reasoning as
// Explore — no client fetch, no CORS, no loading spinner for content that's
// on every visit.
//
// Falls back to the hardcoded lists on failure rather than rendering empty
// sections — a public landing page has to look finished even if Core Trip
// Service happens to be down when someone lands on it.
//
// Fetched concurrently, and settled rather than awaited together: one
// service call failing must not blank the section the other one would have
// filled perfectly well.
export default async function HomePage() {
  const [featureResult, faqResult] = await Promise.allSettled([fetchFeatures(), fetchFaqs()])

  const features =
    featureResult.status === 'fulfilled' && featureResult.value?.length
      ? featureResult.value
      : fallbackFeatures

  const faqs =
    faqResult.status === 'fulfilled' && faqResult.value?.length ? faqResult.value : fallbackFaqs

  return <LandingPage features={features} faqs={faqs} />
}
