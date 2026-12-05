# TravelMate

An AI-powered travel planning app. Browse destinations by country, plan a
trip step by step, and get a day-by-day itinerary with a cost estimate,
packing list and feasibility warnings — then download it as a PDF.

Built as Node.js microservices (Express + Sequelize + MySQL) with a
Next.js frontend.

## Demo

<!--
  To add the full video: edit this file on github.com, drag
  TravelMate-demo-2x.mp4 onto the empty line below this comment, wait for
  the upload to finish, then commit. GitHub turns the link into a player.
-->


<p align="center">
  <img src="docs/demo-preview.gif" alt="The AI Trip Planner generating a Hunza Valley itinerary, flagging that the plan doesn't fully add up, then showing the day-by-day plan" width="860">
</p>

The full walkthrough above (about 2 minutes) covers the landing page, login,
exploring destinations, the Plan a Trip wizard, generating and finalizing an
AI itinerary, and downloading it as a PDF. The preview shows the AI planner
building a plan with live-checked prices and flagging what doesn't add up.

## Features

- **Accounts** — register with email verification (OTP), login with JWT
  access + refresh tokens, forgot/reset password, profile page. Sign-up,
  login and email endpoints are rate-limited.
- **Explore** — a destination library organised by country, with category
  filters, global search, destination detail pages, must-do activities and
  user reviews. Browsing needs no login.
- **Plan a Trip** — a wizard covering trip type, destinations (chosen
  manually or left to the AI), dates, travellers, budget range, interests,
  accommodation preference and special requirements.
- **AI Itinerary** — a day-by-day plan with route order, travel notes,
  budget breakdown and packing suggestions. If the plan doesn't fit the
  time or budget, it says so with plain-language warnings instead of
  producing an unrealistic trip. Prices are grounded in live web results.
- **Dashboard** — trips grouped as Draft, Upcoming, Ongoing and Completed.
- **PDF export** — download a trip's itinerary, generated in the browser.

## Architecture

```
frontend/                 Next.js 16 · React 19 · Tailwind 4      :3000
backend/
  auth-service/           users, OTP, JWT, profile                 :5001
  email-service/          the only service that talks to SMTP      :5003
  core-trip-service/      trips, AI itinerary, destinations        :5004
schema.sql                creates the database and all tables
seed-*.sql                destinations, landing-page features, FAQs
```

- All services share one MySQL database (`travelmate_tm`), but each one
  only reads and writes the tables it owns. Anything else goes through the
  owning service's HTTP API.
- Auth Service issues JWTs. The other services verify them locally with the
  same `JWT_SECRET`, without calling Auth.
- Internal service-to-service calls (Auth → Email) are protected by a
  shared `INTERNAL_API_KEY`, sent as an `x-internal-key` header.
- AI itinerary: **Groq** writes the plan, **Tavily** searches the web for
  current prices, and **Gemini** extracts price facts from those pages.

Every service follows the same layout: `config/`, `models/`, `services/`
(business logic), `controllers/`, `routes/`, `middleware/`, `utils/`,
`server.js`.

## Getting started

### Prerequisites

- Node.js 20 or later
- MySQL 8
- API keys (all have free tiers):
  [Groq](https://console.groq.com),
  [Gemini](https://aistudio.google.com),
  [Tavily](https://tavily.com), and an SMTP account (e.g. Brevo) for
  verification emails

### 1. Create the database

From the repository root:

```bash
mysql -u root -p < schema.sql
mysql -u root -p < seed-destinations.sql
mysql -u root -p < seed-features.sql
mysql -u root -p < seed-faqs.sql
```

`schema.sql` creates the `travelmate_tm` database. The seed files are
idempotent, so they're safe to re-run.

### 2. Install dependencies

```bash
cd backend/auth-service && npm install
cd ../email-service && npm install
cd ../core-trip-service && npm install
cd ../../frontend && npm install
```

### 3. Configure environment variables

Create a `.env` file in each backend service folder. `.env` files are
git-ignored — never commit them.

**Shared values:** `JWT_SECRET` must be identical in `auth-service` and
`core-trip-service`. `INTERNAL_API_KEY` must be identical in `auth-service`
and `email-service`.

`backend/auth-service/.env`

```env
PORT=5001
DB_HOST=localhost
DB_PORT=3306
DB_NAME=travelmate_tm
DB_USER=root
DB_PASSWORD=

JWT_SECRET=
REFRESH_TOKEN_SECRET=
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=7d

OTP_EXPIRY_MINUTES=10
OTP_RESEND_WINDOW_MINUTES=
OTP_MAX_RESENDS_PER_WINDOW=
OTP_MAX_ATTEMPTS=

EMAIL_SERVICE_URL=http://localhost:5003
INTERNAL_API_KEY=
CORS_ORIGINS=http://localhost:3000
```

`backend/email-service/.env`

```env
PORT=5003
DB_HOST=localhost
DB_PORT=3306
DB_NAME=travelmate_tm
DB_USER=root
DB_PASSWORD=

INTERNAL_API_KEY=

SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

`backend/core-trip-service/.env`

```env
PORT=5004
DB_HOST=localhost
DB_PORT=3306
DB_NAME=travelmate_tm
DB_USER=root
DB_PASSWORD=

JWT_SECRET=

GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
GEMINI_API_KEY=
GEMINI_MODEL=
TAVILY_API_KEY=

CORS_ORIGINS=http://localhost:3000
```

The frontend works without configuration. To point it at different URLs,
copy `frontend/.env.example` to `frontend/.env.local` and edit it.

### 4. Run

Start each one in its own terminal:

```bash
cd backend/auth-service && npm start
cd backend/email-service && npm start
cd backend/core-trip-service && npm start
cd frontend && npm run dev
```

Open <http://localhost:3000>. Each backend service has a `GET /health`
endpoint for a quick check.

## API overview

### Auth Service (`:5001`)

| Method | Path | Auth |
|---|---|---|
| POST | `/register` | — |
| POST | `/verify-email` | — |
| POST | `/resend-verification` | — |
| POST | `/login` | — |
| POST | `/refresh-token` | — |
| POST | `/logout` | JWT |
| POST | `/forgot-password` | — |
| POST | `/reset-password` | — |
| GET / PATCH | `/profile` | JWT |

### Core Trip Service (`:5004`)

| Method | Path | Auth |
|---|---|---|
| POST | `/trips` | JWT |
| GET | `/trips?category=draft\|upcoming\|ongoing\|completed` | JWT |
| GET | `/trips/planner-options` | JWT |
| GET / PATCH | `/trips/:id` | JWT |
| POST | `/trips/:id/generate-itinerary` | JWT |
| PATCH | `/trips/:id/itinerary` | JWT |
| POST | `/trips/:id/finalize-plan` | JWT |
| POST | `/trips/:id/complete` | JWT |
| GET | `/destinations?country=&category=&search=` | — |
| GET | `/destinations/countries` | — |
| GET | `/destinations/countries/:country?category=` | — |
| GET | `/destinations/search?q=` | — |
| GET | `/destinations/:id` | — |
| POST | `/destinations` | JWT, admin |
| POST | `/destinations/:id/reviews` | JWT |
| GET | `/features` | — |
| GET | `/faqs` | — |

### Email Service (`:5003`)

| Method | Path | Auth |
|---|---|---|
| POST | `/internal/send-email` | `x-internal-key` |

All responses use the same shape:
`{ success, message, data }` or `{ success, message, errors }`.

## Tech stack

**Backend:** Node.js, Express, Sequelize, MySQL, JSON Web Tokens, bcrypt,
Nodemailer, express-rate-limit
**AI:** Groq (`openai/gpt-oss-120b`), Google Gemini, Tavily
**Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS 4,
framer-motion, lucide-react, jsPDF
