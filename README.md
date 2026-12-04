# Organizador Semanal

Personal weekly planner built as an iPhone-first PWA: daily notes, habit tracker, calendar, and push reminders.

## Stack

- Vite, React, TypeScript
- Supabase (Postgres with RLS, cron, Edge Function for reminders)
- Web Push (VAPID), service worker via `vite-plugin-pwa`
- Vitest and Playwright for tests

## Setup

1. Copy `.env.example` to `.env.local` and fill in your own Supabase URL, publishable key, and VAPID public key.
2. Apply the SQL in `supabase/migrations/` to your own Supabase project.
3. Set `PLANNER_KEY`, the VAPID private key, and the service role key as Edge Function secrets. Never commit them.
4. `npm install` then `npm run dev`.

## Access

The app has no accounts. It sends a long access key in the `x-planner-key` header, and RLS policies compare its hash.
