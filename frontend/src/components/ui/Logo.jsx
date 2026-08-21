import Image from 'next/image'

export function Logo({ dark = false }) {
  return <a href="#top" className={`inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight ${dark ? 'text-[var(--ink)]' : 'text-white'}`} aria-label="TravelMate home">
    <img
  src="/logo.png"
  alt="TravelMate"
  width={42}
  height={42}
  loading="eager"
  className="h-[42px] w-auto shrink-0 rounded-full object-contain"
/>
    <span>TravelMate</span>
  </a>
}
