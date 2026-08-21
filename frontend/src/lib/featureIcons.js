import { Compass, MapPinned, Sparkles } from 'lucide-react'

// Resolves the `icon_name` string the features table stores back into a
// lucide-react component. Deliberately a small, explicit map rather than
// `import * as Icons from 'lucide-react'` with a dynamic `Icons[name]`
// lookup — that pattern reads any icon by string, which stops bundlers
// tree-shaking the library and pulls the ENTIRE icon set (a few hundred
// components) into the client bundle instead of just the ones actually
// used. Adding a new icon means one more import line here.
export const featureIcons = { Sparkles, MapPinned, Compass }

// A row whose icon_name isn't in the map above (typo, or a name added to
// the database before its import was added here) still needs to render
// something rather than crash the landing page.
export const defaultFeatureIcon = Sparkles

export const resolveFeatureIcon = (iconName) => featureIcons[iconName] || defaultFeatureIcon
