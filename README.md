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

### Option 1: IONOS Hosting Plus (GitHub Actions SFTP Auto-Deploy or Manual Upload)
Everything inside `public/` is self-contained for Apache + PHP 7.4/8.x (`PDO SQLite` -> `SQLite3` -> zero-driver JSON fallback, `mod_rewrite` enabled):

**Auto-deploy from GitHub `main` (recommended):**
1. Keep your IONOS domain set to **Connected to Web Space -> `/public`**.
2. In IONOS Hosting Plus, open **Hosting -> FTP & SSH -> SFTP** (or SSH account) to copy your server hostname, username, and password.
3. In your GitHub repo **Settings -> Secrets and variables -> Actions**, add 3 Repository Secrets:
   - `IONOS_SFTP_HOST` (e.g., `homeXXXXXXXXX.1and1-data.host` or `accessXXXXXXXXX.webspace-data.io`)
   - `IONOS_SFTP_USER` (your IONOS SFTP username)
   - `IONOS_SFTP_PASSWORD` (your IONOS SFTP password)
4. Trigger **Actions -> Deploy to IONOS Hosting Plus -> Run workflow** (or push any change under `public/`). Live user submissions inside `/public/data/submissions/` are excluded from overwrite/deletion.

**Manual SFTP / Webspace Explorer upload:**
1. Upload the entire contents of local `public/` into IONOS `/public/` (including hidden files `.htaccess` and `data/.htaccess`).
2. Verify `/api/health` returns `{"status":"ok","service":"opengate.edu","runtime":"php"}` and check that your IONOS domain + SSL certificate point to `/public`.

### Option 2: Python 3 Container / PaaS
Ready to deploy via `Dockerfile`, `Procfile` (Railway/Heroku), or `render.yaml` (Render). Set `OPENGATE_DB_PATH` to a persistent disk path if deploying on ephemeral containers.
