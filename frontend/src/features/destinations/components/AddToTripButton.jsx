'use client'

// Sends a catalog destination into a draft trip from inside Explore.
//
// Explore opens in a NEW TAB from the wizard's Destination step, which is
// deliberate — the draft stays open and mid-edit rather than being navigated
// away from. The cost of that choice was that a traveller who found somewhere
// here had to remember the name and type it back by hand. This closes that
// loop without giving up the separate tab.
//
// It writes straight to the API rather than messaging the other tab, so the
// pick survives closing this tab, and the wizard is only NOTIFIED (see the
// broadcast below) rather than depending on being told.
//
// Only renders when a `tripId` is present — browsing Explore on its own has
// no trip to add to, and a button that needs one would be dead weight there.

import { useState } from 'react'
import { Check, Loader2, Plus } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'

// Same-origin channel the wizard listens on, so a pick shows up in the route
// list immediately instead of on the next refresh. Best-effort: the write has
// already happened by this point, and DestinationStep also refetches when its
// tab regains focus, so a browser without BroadcastChannel still catches up.
export const TRIP_UPDATE_CHANNEL = 'travelmate-trip-updated'

export function AddToTripButton({ tripId, destinationName, className = '' }) {
  const [state, setState] = useState('idle') // idle | saving | added | error
  const [error, setError] = useState('')

  if (!tripId) return null

  async function add(event) {
    // The card wraps this in a <Link>; without both of these, adding a
    // destination would also navigate to its detail page.
    event.preventDefault()
    event.stopPropagation()
    if (state === 'saving' || state === 'added') return

    setState('saving')
    setError('')
    try {
      // Read first: destinations is a whole array on the trip, so appending
      // means knowing what's already there. Two calls, but it avoids
      // clobbering picks made in the wizard tab since this one opened.
      const trip = await tripApi.byId(tripId)
      const existing = Array.isArray(trip.destinations) ? trip.destinations : []

      if (!existing.includes(destinationName)) {
        await tripApi.update(tripId, {
          destinations: [...existing, destinationName],
          // A pick made by hand is a manual pick, whatever the trip said
          // before. Leaving it as 'ai_selected' would mean the planner
          // discards this the moment it chooses its own destinations.
          destination_mode: 'manual',
        })
      }

      setState('added')
      try {
        const channel = new BroadcastChannel(TRIP_UPDATE_CHANNEL)
        channel.postMessage({ tripId: String(tripId) })
        channel.close()
      } catch {
        // Unsupported browser — the wizard's focus refetch covers it.
      }
    } catch (err) {
      setError(err.message || 'Could not add this to your trip.')
      setState('error')
    }
  }

  const added = state === 'added'
  return (
    <div className={className}>
      <button
        type="button"
        onClick={add}
        disabled={state === 'saving' || added}
        className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
          added
            ? 'cursor-default bg-[var(--sage)]/15 text-[var(--sage-deep)]'
            : 'bg-[var(--sage)] text-[var(--ivory)] hover:bg-[var(--sage-deep)] disabled:cursor-wait disabled:opacity-70'
        }`}
      >
        {state === 'saving' ? <Loader2 size={14} className="animate-spin" /> : added ? <Check size={14} /> : <Plus size={14} />}
        {state === 'saving' ? 'Adding…' : added ? 'Added to your trip' : 'Add to trip'}
      </button>
      {error && <p className="mt-1 text-[11px] text-[#9a4b3d]">{error}</p>}
    </div>
  )
}
