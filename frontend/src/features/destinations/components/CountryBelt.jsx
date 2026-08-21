import Link from 'next/link'
import Image from 'next/image'
import { RotatingBelt } from '@/components/ui/RotatingBelt'

// The landing page's rotating country belt. The travelling mechanism
// itself now lives in components/ui/RotatingBelt — this file is just the
// country-shaped skin on top of it (2:3 photo tiles, 4-per-row), unchanged
// from before the extraction.
export function CountryBelt({ countries }) {
  return (
    <RotatingBelt
      items={countries}
      itemKey={(country) => country.slug}
      ariaLabel="country"
      basisClassName="basis-full sm:basis-[calc((100%-20px)/2)] lg:basis-[calc((100%-60px)/4)]"
      renderItem={(country, position) => <CountryTile country={country} priority={position < 4} />}
    />
  )
}

function CountryTile({ country, priority }) {
  return (
    <Link
      href={`/explore/countries/${encodeURIComponent(country.name)}`}
      className="group relative block aspect-[2/3] overflow-hidden rounded-md shadow-[0_18px_44px_rgba(28,26,21,.22)]"
    >
      {/* The source photos are not one shape — 2:3, 3:4, 9:16 and one
          landscape 3:2 — so object-cover crops them all into a shared 2:3
          frame. The further a source sits from 2:3, the more it loses. */}
      <Image
        src={`/cover-photos/${country.slug}.jpg`}
        alt={country.name}
        fill
        priority={priority}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        className="object-cover transition duration-700 group-hover:scale-[1.05]"
      />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(24,22,18,.72),rgba(24,22,18,.12)_42%,transparent_70%)]" />
      <h3 className="absolute inset-x-0 bottom-7 text-center text-sm font-semibold uppercase tracking-[3px] text-[var(--ivory)] sm:text-base">
        {country.name}
      </h3>
    </Link>
  )
}
