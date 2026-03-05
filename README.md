# Expertconnect-Backend

Node/Express API for the Expert Connect directory. Uses Neon (PostgreSQL).

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `ADMIN_SIGNIN_KEY`, `JWT_SECRET`
3. `npm start`

## Env vars

See `.env.example`. For production, set `CORS_ORIGIN` to your frontend URL.
