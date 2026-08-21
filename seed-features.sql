-- =====================================================================
-- TravelMate — Landing page feature cards seed data
-- Core Trip Service · table: features
-- =====================================================================
--
-- Run with:   mysql -u root -p travelmate < seed-features.sql
--
-- Idempotent, same shape as seed-destinations.sql: one INSERT with
-- explicit ids and a single trailing ON DUPLICATE KEY UPDATE, so
-- re-running refreshes rows in place rather than duplicating them. The
-- DELETE below covers the other half of that — an id this file no longer
-- carries would otherwise survive in an already-seeded database forever,
-- since ON DUPLICATE KEY UPDATE only ever touches the ids it is given.
--
-- These are the cards that were previously hardcoded in
-- frontend/src/lib/constants.js — moved here so editing what the landing
-- page says is a data change, not a code change.
--
-- icon_name must be a name the frontend's icon registry
-- (frontend/src/lib/featureIcons.js) actually maps — that file has the
-- full list and is deliberately a small explicit set, not every lucide
-- icon. Add a row's icon there before using a new name here, or the card
-- falls back to a default icon.
-- =====================================================================

USE travelmate_tm;

DELETE FROM features WHERE id NOT IN (1, 5, 6);

INSERT INTO features
  (id, title, description, icon_name, image_url, sort_order)
VALUES

(1, 'AI Trip Planner',
 'Get a personalized, day-by-day itinerary with budget breakdown, generated in seconds from your destination, style, and restrictions.',
 'Sparkles', NULL, 1),

(5, 'Trip Dashboard',
 'All your upcoming, past, and draft trips in one place — downloadable as a PDF.',
 'MapPinned', NULL, 2),

(6, 'Destination Explorer',
 'Browse destinations with must-do activities and real traveler reviews.',
 'Compass', NULL, 3)

ON DUPLICATE KEY UPDATE
  title       = VALUES(title),
  description = VALUES(description),
  icon_name   = VALUES(icon_name),
  image_url   = VALUES(image_url),
  sort_order  = VALUES(sort_order);
