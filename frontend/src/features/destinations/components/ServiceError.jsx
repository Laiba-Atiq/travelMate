import { PlugZap } from 'lucide-react'

// Every Explore page reads from Core Trip Service, so the failure they all
// share is "the service isn't reachable". Saying that plainly — and naming
// the port — beats an empty grid that looks like there are no destinations.
export function ServiceError({ message }) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#e3cfc0] bg-[#faf1e6] px-6 py-8 text-center">
      <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-[#f0dcc6] text-[var(--brown)]">
        <PlugZap size={20} />
      </span>
      <h2 className="font-display text-xl tracking-tight">Destinations are unavailable</h2>
      <p className="mt-2 text-xs leading-6 text-[var(--muted)]">{message}</p>
      <p className="mt-3 text-[11px] leading-5 text-[#a3927a]">
        Core Trip Service should be running on port 5004.
      </p>
    </div>
  )
}
