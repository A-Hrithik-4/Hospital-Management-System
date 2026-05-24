# PULSE+ Hospital Management System

Node.js · Express · MySQL · EJS · AI Assistant (Google Gemini)

## Quick start

```bash
npm install
cp .env.demo .env
# Edit .env — paste your GEMINI_API_KEY
mysql -u root -p < schema.sql
npm start
```

Open http://localhost:3000

## Config files

| File | Purpose |
|------|---------|
| **`.env`** | Your real secrets (API keys). **Never commit or share.** |
| **`.env.demo`** | Safe template for classmates / GitHub. Copy to `.env` and fill in. |

## Sylvie — Holographic AI Engine

- **Option 1 UI**: 3D robot + floating glass hologram cards (live stats from your DB)
- Bottom-right only — the core differentiator of PULSE+
- Gemini AI when quota available; intelligent database fallback otherwise

## Test logins

| Role | Username | Password |
|------|----------|----------|
| Admin | admin_vitals | admin456 |
| Patient | pat_anish | pass456 |
| Doctor | dr_arjun | pass456 |
