import { existsSync } from 'node:fs'
import path from 'node:path'

// SERVER ONLY — this touches the filesystem, so it must be called from a
// server component, never from anything marked 'use client'.
//
// destinations.cover_photo is a relative path like
// `/destinations/pakistan/hunza-valley.jpg`, served by Next from
// `frontend/public`. The row is seeded long before the photo is saved, so
// most rows point at a file that does not exist yet.
//
// next/image throws on a missing local file rather than degrading, and a
// plain <img> would flash a broken icon before any onError handler runs.
// Checking here instead means the card can render a designed placeholder,
// and the real photo appears the moment the file is dropped into place —
// which is exactly how the images are being collected, one at a time.
export function resolveCover(coverPhoto) {
  if (!coverPhoto) return null
  const relative = coverPhoto.startsWith('/') ? coverPhoto.slice(1) : coverPhoto
  return existsSync(path.join(process.cwd(), 'public', relative)) ? coverPhoto : null
}

// Convenience for list pages: attaches `cover` to each row so presentational
// components never have to know about the filesystem.
export const withCovers = (rows = []) => rows.map((row) => ({ ...row, cover: resolveCover(row.cover_photo) }))
