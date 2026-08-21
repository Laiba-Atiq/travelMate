'use client'

// The one selectable pill used across the Plan a Trip wizard — Travellers'
// age mix and gender preference, Budget's per-person/whole-group toggle and
// travel style, Preferences' interests and accommodation.
//
// It lived as a private copy inside each of those three step files before
// this, byte-identical in two of them and a trimmed version in the third.
// That meant any change to how a chip looks — size, the selected colour,
// the hover state — was three separate edits that had to match exactly,
// and one missed copy would leave one step quietly looking different from
// the others for no reason. Hence one definition, imported.
//
// Both icon props are optional and mutually exclusive, which is what lets
// the same component cover all six uses:
//   `iconSrc`  a real image file from /public/icons (the gender and
//              travel-style chips). Those PNGs are full-colour, so the
//              active state forces them to flat white with
//              `brightness-0 invert` — otherwise a small colour icon sits
//              badly on the solid sage fill.
//   `icon`     a lucide component (Budget's Users/User toggle), which
//              inherits the chip's own text colour and needs no such fix.
//   neither    a plain text chip (age groups, interests, accommodation).
//
// There is deliberately no separate checkmark or checkbox here: at this
// size the filled-sage state IS the selected state. The bordered-card
// pattern with a corner checkbox is a different component (see
// TripTypeStep and DestinationStep's PickCell) used where an option needs
// more room than a pill.

export function OptionChip({ active, iconSrc, icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-semibold transition ${
        active
          ? 'border-[var(--sage)] bg-[var(--sage)] text-[var(--ivory)]'
          : 'border-[#e0d4c0] bg-[var(--ivory)] text-[#7b6047] hover:border-[var(--sage-soft)] hover:text-[var(--sage-deep)]'
      }`}
    >
      {iconSrc ? (
        <img src={iconSrc} alt="" className={`size-3.5 object-contain ${active ? 'brightness-0 invert' : ''}`} />
      ) : Icon ? (
        <Icon size={14} />
      ) : null}
      {label}
    </button>
  )
}
