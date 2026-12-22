# OPENGATE.EDU — Global Admissions & Visa Portal

Full-stack web application built on the Bauhaus Neo-Brutalist design system, powered by a zero-dependency Python 3 backend (`ThreadingHTTPServer` + `SQLite`) and multi-page interactive frontend.

## Run Locally

```bash
python3 server.py
```

The server listens on `http://0.0.0.0:8080` (configurable via `PORT` and `HOST` environment variables) and automatically initializes and seeds `data/opengate.db` on first boot.

## Pages & Routes

- `/` — Home, Live Admit Feed, Free Profile Appraisal, Strategic Study Destinations, Partner Consortium, Eligibility Index Audit
- `/destinations` — Destinations & Programs Explorer (18 curated programs, multi-facet filtering, sorting, comparison drawer, direct application)
- `/services` — 6-Stage Execution Protocol, Interactive Visa Pipeline Clearance Tracker, downloadable country Visa Checklists (`.pdf`), Engagement Tracks
- `/success` — Audited Case Dossiers, downloadable Case Audit PDFs, Video/Audio Debrief archives, University Admit Wall, Quick Odds Check
- `/contact` — 6 Global Advisory Hubs, Direct Inquiry Dispatch Tickets, Operational FAQs
- `/book` — 3-Step 1-on-1 Strategy Consultation Booking Engine with `.ics` Calendar Invite generation

## API Endpoints

- `GET /api/health`
- `GET /api/stats`
- `GET /api/destinations`
- `GET /api/programs` (`q`, `country`, `level`, `field`, `intake`, `max_cost`, `tags`, `sort`)
- `GET /api/programs/<id>`
- `GET /api/cases` (`destination`, `degree`, `q`)
- `GET /api/cases/<id>` & `GET /api/cases/<id>/pdf`
- `GET /api/visa-checklists/<country>` & `GET /api/visa-checklists/<country>/pdf`
- `POST /api/assessments`
- `POST /api/consultations`, `GET /api/consultations/<code>`, `GET /api/consultations/<code>/ics`
- `POST /api/applications`
- `POST /api/contact`
- `POST /api/newsletter`

## Hosting

Ready to deploy via `Dockerfile`, `Procfile` (Railway/Heroku), or `render.yaml` (Render). Set `OPENGATE_DB_PATH` to a persistent disk path if deploying on ephemeral containers.
