# Doctor Tracker — Backend API

Node.js + Express + MongoDB (Mongoose) REST API.

```bash
npm install
cp .env.example .env   # set MONGODB_URI, SESSION_SECRET, FRONTEND_URL
npm run dev            # http://localhost:5000
npm run build && npm start
```

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string (required) |
| `SESSION_SECRET` | HMAC secret for session tokens — set a long random value in production |
| `FRONTEND_URL` | Comma-separated CORS allow-list |
| `ADMIN_PASSCODE` | Optional shared passcode login |

Endpoints: `/api/auth/*`, `/api/doctors` (+ `/:id/patients`), `/api/patients`, `/api/analytics`, `/api/health`. All except `status/setup/login/health` require `Authorization: Bearer <token>`.

Hardening: security headers, CORS allow-list, rate-limited login/setup, Zod validation on every write, escaped regex search, central JSON error handler.
