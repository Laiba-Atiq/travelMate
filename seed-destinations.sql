-- =====================================================================
-- TravelMate — Destination Explorer seed data
-- Core Trip Service · table: destinations
-- =====================================================================
--
-- Run with:   mysql -u root -p travelmate < seed-destinations.sql
--
-- Idempotent: one INSERT with explicit ids and a single trailing
-- ON DUPLICATE KEY UPDATE, so re-running refreshes every row rather than
-- creating duplicates or erroring. Edit a row here and re-run to update it.
-- (It is deliberately ONE statement — with several separate INSERTs the
-- ON DUPLICATE clause would only apply to the last one.)
--
-- BALANCE
-- 10 destinations per country, 50 rows total, ids allocated in blocks:
--     Pakistan 1-10   Türkiye 11-20   Japan 21-30   Italy 31-40
--     Switzerland 41-50
-- The earliest version was lopsided (Pakistan 31, Türkiye 3, Japan 3,
-- Italy 1), which made every country except Pakistan look broken in
-- Explore and made the cover-image work impossible to plan. Equal blocks
-- mean exactly 10 images per country folder.
--
-- Ids only ever grow here, so every previously seeded row is overwritten
-- in place by the ON DUPLICATE KEY UPDATE below and nothing is orphaned.
-- There is deliberately no DELETE, because a blanket delete would also
-- remove destinations an admin had created through POST /destinations.
--
-- GRANULARITY — one row is a TRIP, never a stop on one
-- THE RULE: a row must be somewhere a user could reasonably plan a
-- MULTI-DAY TRIP TO — a city, a valley, a region, a park. Somewhere you
-- book several nights and travel out from.
--
-- Individual attractions are NOT rows. No landmarks, monuments, forts,
-- single lakes, waterfalls or museums. Every one of those belongs in the
-- `must_do_activities` array of the destination you would base yourself in
-- to reach it:
--     Badshahi Mosque   -> Lahore            Attabad Lake  -> Hunza Valley
--     Derawar Fort      -> Cholistan Desert  Fairy Meadows -> Hunza Valley
--     Saif-ul-Malook    -> Kaghan Valley     Taxila        -> Islamabad
--     Deosai / Kachura  -> Skardu            Kalam         -> Swat Valley
--
-- Earlier versions broke this in both directions: Badshahi Mosque sat as a
-- sibling card to Karachi (a forty-minute monument beside a 20-million
-- person city), and half the northern valleys were split into one row per
-- lake. Both make the Explore grid meaningless, because the cards stop
-- being comparable to each other.
--
-- The test is "could I spend three nights here", not "is it a settlement".
-- A valley or a national park passes; a lake you photograph in an hour and
-- drive away from does not, however famous it is.
--
-- Each row below carries an ABSORBED comment naming the former rows folded
-- into it, so nothing that was dropped is lost track of.
--
-- CATEGORIES
-- Explore is organised COUNTRY-first:
--     Explore -> Countries -> one Country -> its destinations
-- Categories are FILTERS inside a country's page, never a separate level.
-- `categories` is therefore a JSON array — a destination can appear under
-- several filters, which is how discovery should work (Skardu is mountains,
-- a lake area, a cold desert and a national park all at once).
--
-- THE VOCABULARY — nine values, and only these:
--     City · Mountains · Hill Station · Lake · Beach
--     Desert · Historical · National Park · Ski
--
-- Definitions worth pinning down, because the earlier set was applied
-- loosely and produced tags that were simply untrue:
--   Mountains     any high terrain — valley, range or peak. Replaced
--                 "Mountain Valley", which could not describe the Dolomites
--                 or the Amalfi cliffs without lying about the landform.
--   Hill Station  a purpose-built highland retreat, which is a South Asian
--                 idea. Correct for Murree; it was previously and wrongly
--                 applied to Bursa and Hakone, which are ski and onsen
--                 towns. Kept rather than dropped because the filter bar is
--                 per country, so a category can be local to one country.
--   Desert        genuinely arid. NOT "looks arid" — Cappadocia is
--                 semi-arid steppe at ~350-400mm of rain a year and
--                 Sanliurfa sits on the Mesopotamian plain, so neither is
--                 a desert and Türkiye now has no Desert filter at all.
--   Beach         a SEA coast. Lake shores are covered by Lake, which is
--                 why Lake Garda is not tagged Beach despite its lidos.
--   Ski           a destination people travel to in order to ski.
--
-- Each country's ten were picked so its filter bar has real spread rather
-- than ten rows of the same category. Where a category is genuinely absent
-- from a country it is simply absent — Japan has no Desert or Ski entry,
-- Switzerland has no Beach, and Italy has no Hill Station, because
-- inventing one would be worse than the gap.
--
-- IMAGES
-- cover_photo is a RELATIVE PATH — never image bytes, never an absolute
-- URL. The browser resolves it against the frontend's own origin, so
-- `/destinations/pakistan/hunza-valley.jpg` is served by Next.js from
-- `frontend/public/destinations/pakistan/hunza-valley.jpg`.
--
-- Folders are grouped BY COUNTRY, matching the Explore hierarchy. Country
-- names are slugified (lowercase, hyphenated, unaccented — Türkiye becomes
-- `turkiye`) because a literal space or umlaut would have to be
-- percent-encoded in URLs.
--
-- Until a matching file exists the row still works — only the <img> 404s.
-- =====================================================================

USE travelmate_tm;

INSERT INTO destinations
  (id, name, country, categories, description, best_time_to_visit, must_do_activities, cover_photo)
VALUES

-- =========================== PAKISTAN ================================
-- Historical 4 · Lake 4 · Mountains 4 · City 3 · Desert 3
-- National Park 3 · Beach 2 · Hill Station 2 · Ski 1
-- Every row here is a base you could book several nights in. The landmarks
-- that used to be rows of their own are now activities inside whichever
-- base you would actually reach them from — see the ABSORBED note on each.
(1, 'Hunza Valley', 'Pakistan', '["Mountains","Lake","Historical"]',
 'A high valley in Gilgit-Baltistan ringed by Rakaposhi and Ultar Sar, known for terraced orchards, apricot harvests, spring cherry blossom and the turquoise lake that drowned the old valley road.',
 'April to October; cherry blossom in April, autumn colour in October',
 '["Boat or jet ski on Attabad Lake", "Explore the 700-year-old Baltit Fort", "Visit Altit Fort and its royal garden", "Watch sunrise over Rakaposhi from Eagle''s Nest", "See the Passu Cones at golden hour", "Cross the Hussaini suspension bridge", "Drive up to Khunjerab Pass and the China border", "Side trip to Fairy Meadows and the Nanga Parbat viewpoint", "Browse Karimabad bazaar"]',
 '/destinations/pakistan/hunza-valley.jpg'),
 -- ABSORBED: Attabad Lake, Khunjerab Pass, Fairy Meadows, Passu, Hussaini bridge

(2, 'Skardu', 'Pakistan', '["Mountains","Lake","Desert","National Park"]',
 'The gateway to the Karakoram and the launch point for expeditions to K2, set among cold deserts, turquoise lakes, Balti forts and the Deosai plateau above.',
 'May to September',
 '["Camp beside Sheosar Lake on the Deosai plateau", "Look for Himalayan brown bears on Deosai", "Visit Shigar Fort", "Sandboard the Katpana Cold Desert", "Boat on Upper Kachura Lake", "Eat at the Shangrila aircraft restaurant on Lower Kachura", "Day trip to Manthoka Waterfall", "Walk the shore of Sadpara Lake"]',
 '/destinations/pakistan/skardu.jpg'),
 -- ABSORBED: Deosai National Park, Shangrila Resort, Upper/Lower Kachura

(3, 'Kaghan Valley', 'Pakistan', '["Mountains","Lake"]',
 'A summer valley running north from Balakot to Babusar Top, based in Naran, with alpine lakes at the end of every jeep track and the Kunhar River through the middle.',
 'June to September; snowbound the rest of the year',
 '["Jeep ride up to Lake Saif-ul-Malook", "Trek onward to Ansoo Lake", "Cross Babusar Top into Gilgit-Baltistan", "Stop at Lulusar Lake", "Trout fishing on the Kunhar River", "Stay overnight in Naran"]',
 '/destinations/pakistan/kaghan-valley.jpg'),
 -- ABSORBED: Naran, Lake Saif-ul-Malook, Ansoo Lake, Lulusar, Babusar Top

(4, 'Swat Valley', 'Pakistan', '["Mountains","Lake","Hill Station","Historical","Ski"]',
 'A broad green valley of pine forest, river meadows and Gandharan ruins, running up from Mingora through Kalam to the glacial lakes at its head.',
 'May to September; December to February for skiing at Malam Jabba',
 '["Drive to Mahodand Lake above Kalam", "Ski or ride the chairlift at Malam Jabba", "Walk the Ushu Forest", "Visit Kundol Lake", "See the Butkara Stupa and Swat Museum", "Tour the White Palace at Marghazar", "Camp beside the Swat River"]',
 '/destinations/pakistan/swat-valley.jpg'),
 -- ABSORBED: Kalam, Malam Jabba, Mahodand, Kundol, Mingora

(5, 'Murree', 'Pakistan', '["Hill Station"]',
 'The closest hill station to Islamabad, a colonial-era retreat of pine ridges and viewpoints, and the doorway to the greener Galyat towns beyond it.',
 'March to October; snowfall December to January',
 '["Walk the Mall Road", "Ride the Patriata chairlift and chair car", "Visit Kashmir Point and Pindi Point", "Trek to Mukshpuri Top from Nathia Gali", "Walk the Pipeline Track to Dunga Gali", "Ride the Ayubia chairlift"]',
 '/destinations/pakistan/murree.png'),
 -- ABSORBED: Nathia Gali, Ayubia

(6, 'Islamabad', 'Pakistan', '["City","National Park"]',
 'A planned capital laid out beneath the Margalla Hills, unusually green and quiet for a South Asian city, and within an hour of the Gandharan ruins at Taxila.',
 'March to May, September to November',
 '["Visit Faisal Mosque", "Drive up to Daman-e-Koh", "Hike Trail 5 in the Margallas", "Dine at Pir Sohawa", "Day trip to Taxila and its museum", "See Dharmarajika Stupa and Jaulian monastery", "Boat on Rawal Lake", "Visit Lok Virsa heritage museum"]',
 '/destinations/pakistan/islamabad.jpeg'),
 -- ABSORBED: Taxila

(7, 'Lahore', 'Pakistan', '["City","Historical"]',
 'Pakistan''s cultural capital: Mughal monuments, walled-city bazaars and the country''s most serious food scene, all within the old city and its gardens.',
 'November to March',
 '["Visit Badshahi Mosque at sunset", "Explore Lahore Fort and the Sheesh Mahal", "See the tilework of Wazir Khan Mosque", "Walk the Walled City from Delhi Gate", "Eat on Fort Road Food Street", "Stroll the Shalimar Gardens", "Watch the Wagah Border ceremony", "Visit Iqbal''s tomb and the Lahore Museum"]',
 '/destinations/pakistan/lahore.jpg'),
 -- ABSORBED: Badshahi Mosque, Lahore Fort

(8, 'Karachi', 'Pakistan', '["City","Beach"]',
 'The country''s largest city and main port, a coastal sprawl of colonial architecture, seafood and beaches, and the starting point for the Makran coast.',
 'November to February',
 '["Visit Mohatta Palace", "Walk Clifton Beach at sunset", "Snorkel the rocky shelf at French Beach", "Browse Empress Market", "Eat seafood at Boat Basin", "See Mazar-e-Quaid", "Take the boat to Manora Island"]',
 '/destinations/pakistan/karachi.jpg'),
 -- ABSORBED: French Beach

(9, 'Hingol National Park', 'Pakistan', '["National Park","Desert","Beach"]',
 'Pakistan''s largest national park, a Balochistan landscape of mud volcanoes, wind-carved rock and empty coastline where the Hingol River meets the sea.',
 'October to March',
 '["See the Princess of Hope formation", "Photograph the Sphinx of Balochistan", "Climb the Chandragup mud volcano", "Camp overnight at Kund Malir beach", "Drive the Makran Coastal Highway", "Visit the Hinglaj Mata temple"]',
 '/destinations/pakistan/hingol-national-park.jpg'),
 -- ABSORBED: Kund Malir

(10, 'Cholistan Desert', 'Pakistan', '["Desert","Historical"]',
 'A rolling sand desert south of Bahawalpur, dotted with Abbasi-era forts and seasonal water reservoirs, and host to an annual desert jeep rally.',
 'November to February; the jeep rally is in February',
 '["Circle the forty bastions of Derawar Fort", "Visit the Abbasi Family Mosque", "Attend the Cholistan Desert Jeep Rally", "Camel safari between the desert forts", "See Noor Mahal in Bahawalpur", "Camp overnight in the dunes"]',
 '/destinations/pakistan/cholistan-desert.jpg'),
 -- ABSORBED: Derawar Fort

-- =========================== TÜRKIYE =================================
-- City 8 · Historical 7 · Beach 4 · Mountains 3 · Lake 2
-- National Park 1 · Ski 1   (no Desert — see the vocabulary note above)
(11, 'Istanbul', 'Türkiye', '["City","Historical"]',
 'The only city straddling two continents, layered with Byzantine and Ottoman monuments along the Bosphorus and still the country''s cultural centre.',
 'April to May, September to November',
 '["Visit Hagia Sophia and the Blue Mosque", "Tour Topkapi Palace and its harem", "Cruise the Bosphorus", "Explore the Grand Bazaar and Spice Bazaar", "Descend into the Basilica Cistern", "Walk Balat and Fener", "Watch sunset from Galata Tower", "Cross to Kadikoy on the Asian side"]',
 '/destinations/turkiye/istanbul.jpg'),

(12, 'Cappadocia', 'Türkiye', '["Historical","National Park"]',
 'A volcanic landscape of fairy chimneys and rock-cut churches in central Anatolia, protected as Goreme National Park and famous for its dawn balloon flights.',
 'April to June, September to October',
 '["Hot-air balloon at sunrise", "Explore the Goreme Open-Air Museum", "Descend into Derinkuyu underground city", "Walk the Rose and Red Valleys", "Stay in a cave hotel", "Visit Uchisar Castle", "See the pottery workshops at Avanos"]',
 '/destinations/turkiye/cappadocia.jpg'),

(13, 'Antalya', 'Türkiye', '["City","Beach","Historical"]',
 'The main resort city of the Turkish Mediterranean, where Roman harbours and Lycian ruins sit beside turquoise coastline and the Taurus mountains rise behind.',
 'April to October',
 '["Walk the old town of Kaleici", "Swim at Konyaalti and Lara beaches", "See the Duden Waterfalls", "Day trip to the ruins at Perge and Aspendos", "Raft the Koprulu Canyon", "Ride the Tunektepe cable car", "Visit the Antalya Archaeological Museum"]',
 '/destinations/turkiye/antalya.jpg'),

(14, 'Fethiye', 'Türkiye', '["Beach","Mountains"]',
 'A Lycian harbour town below Babadag mountain, the base for the blue lagoon at Oludeniz, the gorges inland and the boat routes along the turquoise coast.',
 'May to October',
 '["Swim in the Blue Lagoon at Oludeniz", "Paraglide from Babadag mountain", "Wade the Saklikent Gorge", "Boat trip to Butterfly Valley", "Walk a stage of the Lycian Way", "Take a twelve-island boat tour", "See the Amyntas rock tombs", "Wander the ghost village of Kayakoy"]',
 '/destinations/turkiye/fethiye.jpg'),
 -- ABSORBED: Oludeniz, Butterfly Valley, Babadag

(15, 'Izmir', 'Türkiye', '["City","Historical","Beach"]',
 'Turkey''s relaxed third city, strung along an Aegean bay with a palm-lined waterfront, and the base for Ephesus inland and the beach towns of the peninsula.',
 'April to June, September to October',
 '["Day trip to Ephesus and the Library of Celsus", "Walk the Kordon waterfront at sunset", "Browse the Kemeralti bazaar", "Ride the historic Asansor lift", "Swim and windsurf at Cesme and Alacati", "Overnight trip to the Pamukkale travertines", "Visit the house of the Virgin Mary"]',
 '/destinations/turkiye/izmir.jpg'),
 -- ABSORBED: Ephesus, Pamukkale

(16, 'Bodrum', 'Türkiye', '["City","Beach"]',
 'An Aegean resort town built around a Crusader castle and a whitewashed harbour, and the base for gulet cruises along the coast.',
 'May to October',
 '["Tour Bodrum Castle and its underwater archaeology museum", "Take a gulet day cruise", "See the Mausoleum at Halicarnassus site", "Swim at Bitez and Gumbet beaches", "Watch a show at the ancient theatre", "Day trip to Datca or Gumusluk"]',
 '/destinations/turkiye/bodrum.jpg'),

(17, 'Trabzon', 'Türkiye', '["City","Lake","Mountains"]',
 'A Black Sea port backed by the misty, tea-terraced Pontic Alps, and the base for the cliff monastery at Sumela and the lake valleys inland.',
 'June to September',
 '["Visit Sumela Monastery on its cliff face", "Stay overnight at Uzungol lake", "Drive up to the Ayder plateau", "See the Hagia Sophia of Trabzon", "Cross the Sultan Murat plateau", "Try Black Sea kuymak and hamsi"]',
 '/destinations/turkiye/trabzon.jpg'),
 -- ABSORBED: Uzungol, Sumela

(18, 'Bursa', 'Türkiye', '["City","Historical","Mountains","Ski"]',
 'The first Ottoman capital, sitting under Mount Uludag with early Ottoman mosques, thermal baths and Turkey''s main ski resort above it.',
 'December to March for skiing; April to October otherwise',
 '["See the Grand Mosque and the Green Tomb", "Ride the Uludag cable car", "Ski at Uludag in winter", "Visit the Cumalikizik Ottoman village", "Soak in the Cekirge thermal baths", "Eat Iskender kebab where it was invented"]',
 '/destinations/turkiye/bursa.jpg'),

(19, 'Van', 'Türkiye', '["City","Lake","Historical"]',
 'A far-eastern city on the shore of Turkey''s largest lake, under Urartian fortress walls, known for its island churches and its enormous breakfasts.',
 'May to September',
 '["Boat to the Armenian church on Akdamar Island", "Climb Van Castle at sunset", "Eat a full Van breakfast", "Swim in the soda water of Lake Van", "Visit the ruins of Hosap Castle", "See the Van cats at the research centre"]',
 '/destinations/turkiye/van.jpg'),

(20, 'Sanliurfa', 'Türkiye', '["City","Historical"]',
 'A pilgrimage city on the edge of the Mesopotamian plain, beside the oldest known temple complex on earth at Gobekli Tepe.',
 'March to May, September to November',
 '["Visit Gobekli Tepe, the oldest temple on earth", "Walk the carp pools at Balikligol", "Explore the covered bazaar", "See the Sanliurfa Archaeology Museum", "Day trip to the beehive houses of Harran", "Try Urfa kebab and menengic coffee"]',
 '/destinations/turkiye/sanliurfa.jpg'),

-- ============================ JAPAN ==================================
-- City 5 · Historical 5 · Mountains 4 · Lake 3 · National Park 2
-- Beach 1   (no Desert and no Ski entry — neither is a Japan draw here)
(21, 'Tokyo', 'Japan', '["City"]',
 'A capital of dense neighbourhoods and quiet shrines, ranging from Shibuya''s crossings to the gardens of the Imperial Palace.',
 'March to May, September to November',
 '["Cross at Shibuya Scramble", "Visit Senso-ji in Asakusa", "Eat at Tsukiji Outer Market", "See the city from the Tokyo Skytree", "Walk the Meiji Jingu forest approach", "Browse Akihabara after dark", "Stroll the East Gardens of the Imperial Palace", "Day trip to Kamakura or Yokohama"]',
 '/destinations/japan/tokyo.jpg'),

(22, 'Kyoto', 'Japan', '["City","Historical"]',
 'The former imperial capital, holding more than a thousand temples, machiya townhouses and the Gion geisha district.',
 'Late March to April for blossom, November for autumn colour',
 '["Walk the Fushimi Inari torii gates", "Visit Kinkaku-ji, the Golden Pavilion", "Stroll the Arashiyama bamboo grove", "Explore Gion at dusk", "See the stage at Kiyomizu-dera", "Sit with the rock garden at Ryoan-ji", "Take part in a tea ceremony", "Walk the Philosopher''s Path in blossom season"]',
 '/destinations/japan/kyoto.jpg'),

(23, 'Osaka', 'Japan', '["City"]',
 'Japan''s kitchen: a merchant city built around street food, a reconstructed castle and the neon of Dotonbori.',
 'March to May, September to November',
 '["Eat takoyaki in Dotonbori", "Visit Osaka Castle", "Explore Kuromon Ichiba Market", "Ride the Tempozan Ferris wheel", "Spend a day at Universal Studios Japan", "Drink in the Shinsekai backstreets", "See the Umeda Sky Building floating garden", "Day trip to Kobe or Himeji Castle"]',
 '/destinations/japan/osaka.jpg'),

(24, 'Fuji Five Lakes', 'Japan', '["Mountains","Lake","National Park"]',
 'The lake district at the northern foot of Mount Fuji, inside Fuji-Hakone-Izu National Park — the classic base for climbing the peak or simply watching it across the water.',
 'July to early September to climb; year-round for the views',
 '["Climb Mount Fuji to the summit in season", "Photograph the peak from Lake Kawaguchi", "Visit the Chureito Pagoda viewpoint", "Ride the Kachi Kachi ropeway", "Walk the Aokigahara forest trails", "Soak in a lakeside onsen facing Fuji", "Cycle around Lake Yamanaka"]',
 '/destinations/japan/fuji-five-lakes.jpg'),
 -- ABSORBED: Mount Fuji itself — the mountain is the activity, the lakes are the base

(25, 'Hakone', 'Japan', '["Mountains","Lake"]',
 'A hot-spring town in the hills southwest of Tokyo, circled by a loop of cable cars, pirate boats and open-air art museums.',
 'March to May, September to November',
 '["Soak in a ryokan onsen", "Ride the Hakone Ropeway over Owakudani", "Cruise Lake Ashi to the floating torii", "Visit the Hakone Open-Air Museum", "Eat a black egg at the Owakudani vents", "Walk the cedar avenue of the old Tokaido road", "Complete the full Hakone loop by rail, cable car and boat"]',
 '/destinations/japan/hakone.jpg'),

(26, 'Nara', 'Japan', '["City","Historical"]',
 'Japan''s first permanent capital, where free-roaming sika deer share a parkland of ancient temples and the vast Todai-ji Great Buddha hall.',
 'March to May, October to November',
 '["Meet the deer in Nara Park", "See the Great Buddha at Todai-ji", "Walk the lantern paths of Kasuga Taisha", "Visit Horyu-ji, the oldest wooden building on earth", "Climb Mount Wakakusa at sunset", "Wander the Naramachi merchant quarter", "See the pagoda of Kofuku-ji", "Day trip to the cherry slopes of Yoshino"]',
 '/destinations/japan/nara.jpg'),

(27, 'Hiroshima', 'Japan', '["City","Historical"]',
 'A rebuilt riverside city whose Peace Memorial Park preserves the Atomic Bomb Dome, with the island shrine of Miyajima across the bay.',
 'March to May, September to November',
 '["Visit the Peace Memorial Museum", "See the Atomic Bomb Dome", "Ferry to Miyajima for the floating torii", "Eat Hiroshima-style okonomiyaki", "Climb Mount Misen on Miyajima", "Walk the Peace Memorial Park at dusk", "Stroll the Shukkei-en garden", "See Hiroshima Castle"]',
 '/destinations/japan/hiroshima.jpg'),

(28, 'Okinawa', 'Japan', '["Beach"]',
 'A subtropical island chain far south of the mainland, with coral reefs, white sand and a distinct Ryukyuan culture and cuisine.',
 'April to June, October to November; typhoons peak in August and September',
 '["Snorkel or dive the Kerama Islands", "Visit Shuri Castle", "Swim at Emerald Beach", "See the whale sharks at Churaumi Aquarium", "Kayak the Yanbaru mangroves", "Walk the Cape Manzamo cliffs", "Eat Okinawa soba and taco rice", "Ferry out to Zamami or Tokashiki"]',
 '/destinations/japan/okinawa.jpg'),

(29, 'Nikko', 'Japan', '["Historical","National Park","Mountains","Lake"]',
 'A mountain shrine town north of Tokyo where the lavish Tosho-gu mausoleum sits inside a national park of waterfalls, lakes and cedar avenues.',
 'Late April to May, October to early November for autumn colour',
 '["Tour the Tosho-gu shrine complex", "See Kegon Falls", "Drive the Irohazaka switchbacks", "Walk beside Lake Chuzenji", "Cross the Shinkyo sacred bridge", "Hike the Senjogahara marshland trail", "Soak in the Yumoto hot springs", "Ride the Akechidaira ropeway for autumn colour"]',
 '/destinations/japan/nikko.jpg'),

(30, 'Takayama', 'Japan', '["Historical","Mountains"]',
 'A preserved castle town high in the Japanese Alps, with an Edo-era merchant quarter, morning riverside markets and the thatched valley villages within reach.',
 'April and October for the festivals; January to February for snow',
 '["Walk the Sanmachi Suji old town", "Browse the riverside morning markets", "Day trip to the gassho farmhouses of Shirakawa-go", "Visit the Hida Folk Village", "See the floats at the Takayama Festival", "Try Hida beef at a local grill", "Soak in the Okuhida hot springs"]',
 '/destinations/japan/takayama.jpg'),
 -- ABSORBED: Shirakawa-go, Gokayama

-- ============================ ITALY ==================================
-- Historical 6 · City 5 · Mountains 3 · Beach 2 · Lake 2
-- National Park 2 · Ski 1   (no Desert or Hill Station entry)
(31, 'Rome', 'Italy', '["City","Historical"]',
 'A capital where imperial ruins, Baroque piazzas and Vatican art sit within walking distance of one another.',
 'April to June, September to October',
 '["Tour the Colosseum and Roman Forum", "Visit the Vatican Museums and Sistine Chapel", "Throw a coin in the Trevi Fountain", "Walk Trastevere in the evening", "Stand under the Pantheon oculus", "Climb the Spanish Steps", "See St Peter''s Basilica and its dome", "Wander the Villa Borghese gardens"]',
 '/destinations/italy/rome.jpg'),

(32, 'Venice', 'Italy', '["City","Historical"]',
 'A city built across a lagoon on more than a hundred islands, where canals replace streets and the whole centre is a UNESCO site.',
 'April to June, September to October; carnival in February',
 '["Ride a vaporetto down the Grand Canal", "Visit St Mark''s Basilica and the Doge''s Palace", "Get lost in Cannaregio and Dorsoduro", "Day trip to Burano and Murano", "Cross the Rialto Bridge at dawn", "Take a gondola through the back canals", "Climb the St Mark''s campanile", "See the Peggy Guggenheim Collection"]',
 '/destinations/italy/venice.jpg'),
 -- ABSORBED: Burano, Murano

(33, 'Florence', 'Italy', '["City","Historical"]',
 'The cradle of the Renaissance, a compact Tuscan city of domes, galleries and workshops that has changed little since the Medici.',
 'April to June, September to October',
 '["Climb Brunelleschi''s Duomo", "See Michelangelo''s David at the Accademia", "Visit the Uffizi Gallery", "Watch sunset from Piazzale Michelangelo", "Cross the Ponte Vecchio", "Walk the Boboli Gardens", "Eat a bistecca alla fiorentina", "Day trip to Siena and the Chianti hills"]',
 '/destinations/italy/florence.jpg'),
 -- ABSORBED: Siena, Chianti

(34, 'Milan', 'Italy', '["City"]',
 'Italy''s design and finance capital, built around a pinnacled Gothic cathedral and a nineteenth-century glass shopping gallery.',
 'April to June, September to October',
 '["Go up onto the Duomo rooftop", "Book ahead for da Vinci''s Last Supper", "Walk the Galleria Vittorio Emanuele II", "Browse the Brera and Navigli districts", "See an opera at La Scala", "Visit the Sforza Castle", "Take an aperitivo along the canals", "Shop the Quadrilatero della Moda"]',
 '/destinations/italy/milan.jpg'),

(35, 'Amalfi Coast', 'Italy', '["Beach","Mountains"]',
 'A stretch of Campanian coastline where pastel towns are stacked on cliffs above the Tyrrhenian Sea, linked by one famously narrow road.',
 'May to June, September to October',
 '["Drive or bus the coastal road to Positano", "Walk the Path of the Gods", "Visit the cathedral at Amalfi", "Boat trip to Capri and the Blue Grotto", "See the villa gardens of Ravello", "Swim from the Fornillo beach", "Take a lemon grove and limoncello tour", "Ferry between the coastal towns"]',
 '/destinations/italy/amalfi-coast.jpg'),
 -- ABSORBED: Positano, Ravello, Capri

(36, 'Cinque Terre', 'Italy', '["Beach","National Park","Historical"]',
 'Five Ligurian fishing villages terraced into the cliffs inside a national park, connected by coastal footpaths and a single rail line.',
 'May to June, September to October',
 '["Hike the Sentiero Azzurro between villages", "Swim at Monterosso''s beach", "See Vernazza harbour from the castle", "Take the train between all five towns", "Watch sunset from Manarola", "Eat trofie al pesto and fried anchovies", "Kayak the coast between villages", "Climb to the sanctuary above Riomaggiore"]',
 '/destinations/italy/cinque-terre.jpg'),
 -- ABSORBED: Monterosso, Vernazza, Manarola, Corniglia, Riomaggiore

(37, 'Lake Como', 'Italy', '["Lake","Mountains"]',
 'A branched glacial lake under the Lombard pre-Alps, lined with villa gardens and steep lakeside villages reached by ferry.',
 'April to June, September to October',
 '["Ferry between Bellagio, Varenna and Menaggio", "Tour Villa del Balbianello", "Ride the Brunate funicular above Como", "Walk the Greenway del Lago", "See the gardens of Villa Carlotta", "Swim from a lakeside lido", "Kayak the shoreline at Varenna", "Hike the Wall of Como ridge"]',
 '/destinations/italy/lake-como.jpg'),
 -- ABSORBED: Bellagio, Varenna, Menaggio

(38, 'Dolomites', 'Italy', '["Mountains","National Park","Ski"]',
 'A UNESCO-listed range of pale limestone towers in the north-eastern Alps, with via ferrata routes in summer and ski circuits in winter.',
 'June to September for hiking; December to March for skiing',
 '["Hike the Tre Cime di Lavaredo loop", "Ski the Sellaronda circuit", "See Lago di Braies at dawn", "Drive the Great Dolomites Road", "Ride the Seceda cable car above Ortisei", "Try a via ferrata route", "Stay in a mountain rifugio", "Walk the Alpe di Siusi meadows"]',
 '/destinations/italy/dolomites.jpg'),
 -- ABSORBED: Lago di Braies, Tre Cime, Alpe di Siusi

(39, 'Naples', 'Italy', '["City","Historical"]',
 'A loud, layered port city under Vesuvius, birthplace of the pizza and the gateway to Pompeii, Herculaneum and the Bay of Naples.',
 'April to June, September to October',
 '["Walk the excavated streets of Pompeii", "Climb Vesuvius for the crater view", "Eat a pizza in the historic centre", "Visit the National Archaeological Museum", "Day trip to Herculaneum", "Explore Napoli Sotterranea"]',
 '/destinations/italy/naples.jpg'),

(40, 'Lake Garda', 'Italy', '["Lake","Historical"]',
 'Italy''s largest lake, mountainous and windswept in the north and gentle and vine-covered in the south, ringed by castles and lidos.',
 'May to September',
 '["Visit Sirmione and the Scaliger castle", "Windsurf or sail at Torbole", "Walk the Ponale cliff path above Riva del Garda", "Swim from the Jamaica Beach rocks", "Bathe in the Sirmione thermal springs", "Ferry across to Malcesine and its castle", "Ride the Monte Baldo cable car", "Spend a day at Gardaland"]',
 '/destinations/italy/lake-garda.jpg'),
 -- ABSORBED: Sirmione, Riva del Garda, Malcesine

-- ========================= SWITZERLAND ===============================
-- Lake 7 · City 5 · Mountains 4 · Historical 3 · Ski 3 · National Park 1
-- No Beach, Desert or Hill Station entry. Switzerland is landlocked and
-- has no arid region, and its highland resorts are ski towns rather than
-- hill stations — which is exactly why Ski exists as a category and why
-- leaving those three out is the honest answer.
(41, 'Zermatt', 'Switzerland', '["Mountains","Ski"]',
 'A car-free alpine village under the Matterhorn, reached only by train, and the base for the highest cable car and ski runs in Europe.',
 'December to April for skiing; July to September for hiking',
 '["See the Matterhorn from the Gornergrat railway", "Ride up to the Matterhorn Glacier Paradise", "Walk to the Riffelsee for the reflection", "Ski the Zermatt-Cervinia slopes", "Hike the Five Lakes Trail", "Cross the Charles Kuonen suspension bridge"]',
 '/destinations/switzerland/zermatt.jpg'),

(42, 'Interlaken', 'Switzerland', '["Lake","Mountains","Ski"]',
 'A resort town wedged between Lake Thun and Lake Brienz, and the gateway to the Jungfrau region''s waterfalls, glaciers and mountain railways.',
 'June to September for hiking; December to March for snow',
 '["Take the train to Jungfraujoch, the Top of Europe", "Visit the Lauterbrunnen valley and Staubbach Falls", "Ride the First cliff walk above Grindelwald", "Paraglide over the two lakes", "Walk up Harder Kulm for the panorama", "Cruise Lake Thun to Oberhofen Castle", "Descend into the Trümmelbach Falls"]',
 '/destinations/switzerland/interlaken.jpg'),
 -- ABSORBED: Jungfraujoch, Lauterbrunnen, Grindelwald

(43, 'Lucerne', 'Switzerland', '["City","Lake","Historical"]',
 'A lakeside city of covered wooden bridges and painted facades, ringed by the peaks of central Switzerland and the steamers of Lake Lucerne.',
 'May to October',
 '["Cross the Chapel Bridge and its painted panels", "See the Lion Monument", "Ride the cogwheel railway up Mount Pilatus", "Take the steamer across Lake Lucerne", "Go up Mount Rigi, the queen of the mountains", "Walk the Musegg Wall towers", "Visit the Swiss Museum of Transport"]',
 '/destinations/switzerland/lucerne.jpg'),

(44, 'Zurich', 'Switzerland', '["City","Lake"]',
 'Switzerland''s largest city, set where the Limmat leaves its lake, mixing a medieval old town with the country''s densest run of galleries and bars.',
 'April to October',
 '["Wander the Altstadt and Niederdorf lanes", "See the Chagall windows at Fraumünster", "Swim at a lakeside badi in summer", "Walk Bahnhofstrasse", "Ride up the Uetliberg for the city view", "Visit the Kunsthaus Zürich", "Cruise Lake Zurich"]',
 '/destinations/switzerland/zurich.jpg'),

(45, 'Geneva', 'Switzerland', '["City","Lake"]',
 'A French-speaking city at the foot of Lake Geneva, home to the United Nations and CERN, with the Alps and the Jura rising on either side.',
 'May to September',
 '["See the Jet d''Eau on the lakefront", "Tour the Palais des Nations", "Visit CERN and the Science Gateway", "Walk the old town to St Pierre Cathedral", "Ride the cable car up Mont Salève", "Swim at the Bains des Pâquis"]',
 '/destinations/switzerland/geneva.jpg'),

(46, 'Bern', 'Switzerland', '["City","Historical"]',
 'The Swiss capital, a UNESCO-listed medieval old town wrapped in a bend of the Aare, with six kilometres of arcades and a clock tower from 1530.',
 'April to October',
 '["Watch the Zytglogge clock strike the hour", "Walk the arcades of the old town", "See the bears at the Bear Park", "Float or swim the Aare in summer", "Visit the Zentrum Paul Klee", "Climb the Bern Minster tower", "Take in the Rose Garden view"]',
 '/destinations/switzerland/bern.jpg'),

(47, 'Montreux', 'Switzerland', '["Lake","Historical"]',
 'A mild lakeside town on the Swiss Riviera, backed by the terraced Lavaux vineyards and best known for its island castle and its July jazz festival.',
 'May to September; the jazz festival is in July',
 '["Tour the Château de Chillon", "Walk the Lavaux vineyard terraces", "Ride the cogwheel train to Rochers-de-Naye", "Stroll the lakeside flower promenade", "Visit Freddie Mercury''s statue", "Take the Golden Pass line to Gstaad"]',
 '/destinations/switzerland/montreux.jpg'),

(48, 'St. Moritz', 'Switzerland', '["Mountains","Lake","Ski"]',
 'A high Engadin resort beside its own frozen-in-winter lake, the birthplace of alpine winter tourism and the start of the Bernina Express.',
 'December to March for winter sports; June to September for hiking',
 '["Ski the Corviglia and Corvatsch slopes", "Ride the Bernina Express over the pass", "Walk the Lake St. Moritz circuit", "Watch the White Turf races on the frozen lake", "Take the funicular to Muottas Muragl", "Hike the Engadin lakes trail"]',
 '/destinations/switzerland/st-moritz.jpg'),

(49, 'Lugano', 'Switzerland', '["City","Lake"]',
 'Italian-speaking Switzerland on a subtropical lake, with palm-lined promenades, Lombard architecture and two peaks rising straight from the water.',
 'April to October',
 '["Ride the funicular up Monte Brè", "Take the cable car to Monte San Salvatore", "Boat to the village of Gandria", "Walk the lakeside Parco Ciani", "See the frescoes at Santa Maria degli Angioli", "Day trip to Bellinzona''s three castles"]',
 '/destinations/switzerland/lugano.jpg'),

(50, 'Swiss National Park', 'Switzerland', '["National Park","Mountains"]',
 'The country''s only national park and the oldest in the Alps, a strictly protected Engadin wilderness where nature is left entirely to itself.',
 'June to October; the park closes for the winter',
 '["Walk the Il Fuorn to Val dal Botsch trail", "Look for ibex, chamois and marmots", "Visit the National Park Centre at Zernez", "Watch the autumn deer rut", "Hike up to Munt la Schera", "See the bearded vultures over Val Trupchun"]',
 '/destinations/switzerland/swiss-national-park.jpg')

ON DUPLICATE KEY UPDATE
  name               = VALUES(name),
  country            = VALUES(country),
  categories         = VALUES(categories),
  description        = VALUES(description),
  best_time_to_visit = VALUES(best_time_to_visit),
  must_do_activities = VALUES(must_do_activities),
  cover_photo        = VALUES(cover_photo);
