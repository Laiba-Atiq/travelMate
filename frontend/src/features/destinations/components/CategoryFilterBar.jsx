import Link from 'next/link'

// Filters, not navigation levels. The bar only offers categories that this
// country actually has — Pakistan shows Desert, Japan does not — and the
// API returns the full list even when one is selected, so choosing a filter
// never empties the bar you are filtering with.
//
// Plain links rather than a client component: the selected category lives
// in the URL, which means it survives a refresh and can be shared.
export function CategoryFilterBar({ country, categories, active }) {
  if (!categories?.length) return null
  const base = `/explore/countries/${encodeURIComponent(country)}`
  const chip = 'rounded-full border px-4 py-2 text-xs font-semibold transition'
  const on = 'border-[var(--sage)] bg-[var(--sage)] text-[var(--ivory)]'
  const off = 'border-[#dfd2bd] bg-[var(--ivory)] text-[#7b6047] hover:border-[var(--sage-soft)] hover:text-[var(--sage-deep)]'

  return (
    <div className="flex flex-wrap gap-2">
      <Link href={base} className={`${chip} ${active ? off : on}`}>All</Link>
      {categories.map((category) => (
        <Link
          key={category}
          href={`${base}?category=${encodeURIComponent(category)}`}
          className={`${chip} ${active === category ? on : off}`}
        >
          {category}
        </Link>
      ))}
    </div>
  )
}
