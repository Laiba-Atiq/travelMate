import { AppHeader } from '@/components/layout/AppHeader'

export const metadata = {
  title: 'Explore — TravelMate',
  description: 'A discovery library of places worth planning a trip around.',
}

// Explore is public — browsing needs no login, so this sits OUTSIDE the
// (app) route group and its guard. It shares AppHeader all the same, which
// adapts itself: the five sections plus bell and avatar when there is a
// session, Login/Sign Up when there is not. Explore is reachable both ways,
// so it must not look like a different app depending on which you are.
export default function ExploreLayout({ children }) {
  return (
    // pt-20/24 matches AppHeader's own footprint now that it's `fixed` — see
    // the same note in (app)/layout.jsx.
    <div className="min-h-screen bg-[#f5efe4] pt-20 sm:pt-24">
      <AppHeader />
      {children}
    </div>
  )
}
