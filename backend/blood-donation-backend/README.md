# Uyir Kodai - Backend (REST API + SQLite)

A real backend for a blood donation app — **API only, no frontend included**.
**Zero npm dependencies** — it runs with nothing but Node.js itself, using
Node's built-in `node:sqlite` module for storage and `node:http` for the
server. No `npm install` step, no native build tools, nothing to go wrong
on install.

> ✅ Every endpoint below was actually run and tested with curl before this
> was handed to you — see "What was tested" at the bottom.

---

## Requirements

- **Node.js 22.5 or newer** (needed for the built-in `node:sqlite` module).
  Check your version: `node -v`
  If you're on an older Node, either upgrade Node, or swap `db.js` to use
  `better-sqlite3` instead (`npm install better-sqlite3` — same API shape).

## Run it

```bash
node server.js
```

That's it — no build step, no install step. The server starts at:

```
http://localhost:3000
```

`GET /` returns a small JSON index of available endpoints (there is no HTML
page — this is a pure JSON API). A SQLite file (`blood_donation.db`) is
created automatically next to `server.js` on first run, pre-seeded with 3
sample donors and 1 sample request so you have data to query right away.

To use a different port: `PORT=8080 node server.js`

---

## API Reference

Base URL: `http://localhost:3000/api`

| Method | Path | Body | Description |
|---|---|---|---|
| GET | `/health` | — | Health check |
| GET | `/stats` | — | `{ donorCount, activeRequestCount }` |
| GET | `/donors` | — | List donors. Query: `?bloodGroup=O%2B&city=chennai` |
| POST | `/donors` | `{ name, phone, bloodGroup, city, lastDonated? }` | Register a donor |
| GET | `/requests` | — | List requests. Query: `?bloodGroup=&city=&status=active` |
| POST | `/requests` | `{ patientName, bloodGroup, hospital, city, contact, urgency? }` | Post a blood request |
| POST | `/requests/:id/fulfill` | — | Mark a request as fulfilled |

`bloodGroup` must be one of `A+ A- B+ B- AB+ AB- O+ O-`.
`phone` / `contact` must be exactly 10 digits.
`urgency` is one of `Normal | Urgent | Critical` (defaults to `Normal`).

All responses are JSON. Validation failures return `422` with `{ "error": "..." }`.
CORS is open (`Access-Control-Allow-Origin: *`) so any frontend — web app,
native Android/iOS app, or a tool like Postman — can call this from anywhere.

### Examples

```bash
# Register a donor
curl -X POST http://localhost:3000/api/donors \
  -H "Content-Type: application/json" \
  -d '{"name":"Arun Kumar","phone":"9840012345","bloodGroup":"O+","city":"Chennai - Adyar"}'

# Find O+ donors in Chennai
curl "http://localhost:3000/api/donors?bloodGroup=O%2B&city=chennai"

# Post a blood request
curl -X POST http://localhost:3000/api/requests \
  -H "Content-Type: application/json" \
  -d '{"patientName":"Lakshmi S.","bloodGroup":"O-","hospital":"Apollo Hospital","city":"Chennai","contact":"9840011122","urgency":"Critical"}'

# Mark request #1 as fulfilled
curl -X POST http://localhost:3000/api/requests/1/fulfill
```

---

## Project structure

```
blood-donation-backend-api/
├── server.js          → HTTP server, routing, request validation (no static file serving)
├── db.js               → SQLite schema, seeding, queries
├── package.json
└── blood_donation.db    → created automatically on first run (gitignored)
```

---

## Deploying it for real (so it's reachable from outside localhost)

Any host that gives you Node 22.5+ works, since there are no native
dependencies to compile. Good free-tier options: **Render**, **Railway**,
**Fly.io**. General steps:
1. Push this folder to a GitHub repo
2. Connect the repo on your chosen host, set the start command to `node server.js`
3. Once deployed you'll get a public URL like `https://your-app.onrender.com`
4. Point whatever frontend or app you build at that URL, e.g.
   `fetch("https://your-app.onrender.com/api/donors")`

**Note on SQLite + hosting:** most free hosts wipe the filesystem on
redeploy/restart, which would reset your data. Fine for demos; for
production swap in a hosted Postgres/MySQL (the `db.js` functions are
already isolated behind a small API, so only that one file would need to
change).

This same API is exactly what a native Android app would call too —
Retrofit/OkHttp on the Android side hitting these same `/api/donors` and
`/api/requests` endpoints.

---

## What was tested

Before delivering, this was actually run (not just written) and verified
with curl: root index, health check, stats, list/filter/create donors,
create/fulfill requests, validation errors (bad phone → 422, bad blood
group → 422), CORS preflight, and 404 handling for unknown routes.
