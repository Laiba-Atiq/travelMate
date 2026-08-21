// Small shared bits of the Plan a Trip wizard that aren't components.
// Each of these existed as a private copy in two step files before — the
// kind of duplication that stays invisible until the two copies disagree.

// How long a text field waits after the last keystroke before saving.
// Shared so the steps that autosave prose (DestinationStep's origin/
// country fields, BudgetStep's amounts) can't end up feeling different
// from each other because one copy was tuned and the other forgotten.
// Steps whose input is entirely clicks — TripType, Travellers,
// Preferences — deliberately don't use this at all: a discrete choice
// commits immediately.
export const SAVE_DELAY = 700

// Chip vocabularies arrive from the API lowercased ("nature", "infants")
// because that's the exact string the backend validates against. This is
// display-only — never feed the result back into a save.
export function titleCase(value) {
  return value.replace(/(^|\s)\w/g, (c) => c.toUpperCase())
}
