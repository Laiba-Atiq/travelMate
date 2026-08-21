-- =====================================================================
-- TravelMate — Landing page FAQ seed data
-- Core Trip Service · table: faqs
-- =====================================================================
--
-- Run with:   mysql -u root -p travelmate_tm < seed-faqs.sql
--
-- Idempotent, same shape as seed-features.sql: explicit ids and a single
-- trailing ON DUPLICATE KEY UPDATE, so re-running refreshes rows in place
-- rather than duplicating them. The DELETE covers the other half — an id
-- this file no longer carries would otherwise survive forever, since
-- ON DUPLICATE KEY UPDATE only ever touches the ids it is given.
--
-- EVERY ANSWER HERE MUST BE TRUE OF THE APP AS IT STANDS. These are the
-- first claims a visitor reads, and an FAQ describing a feature that was
-- removed is worse than no FAQ at all. When something is cut, its answer
-- goes with it — that is why there is no longer anything here about
-- travelling with strangers, group chats, agency offers or expense
-- tracking.
-- =====================================================================

USE travelmate_tm;

DELETE FROM faqs WHERE id NOT IN (1, 2, 3, 4);

INSERT INTO faqs
  (id, question, answer, sort_order)
VALUES

(1, 'What is TravelMate?',
 'TravelMate turns a rough idea into a real, day-by-day trip plan. Tell it where you are setting off from, where you would like to go, your dates and what you can spend, and it builds an itinerary shaped around all of it — including what each day is likely to cost. You can also browse the destination library first if you are still deciding where to go.',
 1),

(2, 'How does the trip planner work?',
 'Eight short steps: solo or group, where you are going, your dates, who is travelling, your budget, the things you enjoy, and anything the plan needs to work around — dietary needs, accessibility, or whatever else matters. The planner then orders your destinations by real geography, allows honest travel time between them, and returns a day-by-day plan with every cost broken out as its own line rather than a lump sum.',
 2),

(3, 'Are the prices in my plan real?',
 'Where we can find them, yes. Before planning, TravelMate searches the live web for actual fares, nightly rates and fuel prices on your route, and builds the plan from those figures. Anything taken from a real source is labelled and linked so you can check it yourself, and everything else is clearly marked an estimate. Totals are always added up from the individual lines, never asserted — so the number at the bottom always matches the ones above it. If a price lookup fails, the plan still gets made and simply says the figures are estimates.',
 3),

(4, 'Can I change the plan once it is generated?',
 'Yes. While a trip is still a draft you can reword any part of any day, correct or delete any cost line, and the totals recalculate from whatever is left. If a fare looks wrong, replace it with the figure you were actually quoted. You can also regenerate the whole plan from scratch, though that replaces your edits. Once you are happy, finalize the trip and it moves to your dashboard, where any trip can be downloaded as a PDF.',
 4)

ON DUPLICATE KEY UPDATE
  question   = VALUES(question),
  answer     = VALUES(answer),
  sort_order = VALUES(sort_order);
