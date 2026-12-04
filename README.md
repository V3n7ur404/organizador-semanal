<div align="center">

# Organizador Semanal

**A calm, iPhone-first weekly planner: daily notes, habits, a calendar, and push reminders that arrive even when the app is closed.**

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge%20Functions-3ecf8e?logo=supabase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-a8406a)
![WCAG](https://img.shields.io/badge/WCAG-2.2%20AA-2b2230)

<img src="docs/images/today-light.png" alt="Today screen, light theme" width="240">
<img src="docs/images/today-dark.png" alt="Today screen, dark theme" width="240">

</div>

> The interface is in Brazilian Portuguese. The screenshots are the approved design mockups, with made-up sample data.

## Why this exists

Paper planners get lost, and calendar apps are built for meetings, not for a day that is half errands and half habits. This project started from a simple routine in a notes app: one note per day, a habit tracker, and a rule that **any task left open moves to the next day by itself**.

The goal was to turn that routine into a small, dedicated app for one person on one phone:

- open straight into **today's note**
- add a task in a few taps
- see unfinished tasks roll forward without doing anything
- tick off habits
- get a **notification on the phone before a task starts**, even with the app closed

There are no accounts, no feeds, and no social features. One user, one phone, nothing else to manage.

## The story

1. **Design first.** Before any code, every screen was drawn as an HTML mockup and reviewed in light and dark themes. The visual system, the tokens, and the sizes were approved on paper before the first line of the app existed.
2. **Accessibility as a rule, not a polish step.** Text contrast of at least 4.5:1, 44 × 44 px touch targets, no text under 13 px, color never used alone, and respect for "reduce motion". Mockups were measured with Lighthouse and fixed until they passed.
3. **Build in phases.** App shell and install flow, then the daily note, habits, calendar, and finally reminders. Each phase went through tests and an independent review before the next one started.
4. **Reminders were the hard part.** Web Push on iOS only works for an installed PWA, so the whole flow (permission, subscription, scheduled delivery, recalculation when a task moves) was built and tested against that constraint.
5. **Open-sourced with a clean history.** The code was published from a fresh repository so that nothing from the private development history is included.

## Screens

<table>
  <tr>
    <td align="center"><img src="docs/images/habits-light.png" alt="Habits, light" width="220"><br><sub><b>Habits</b><br>streaks and a monthly view</sub></td>
    <td align="center"><img src="docs/images/habits-dark.png" alt="Habits, dark" width="220"><br><sub><b>Dark theme</b><br>follows the iPhone setting</sub></td>
    <td align="center"><img src="docs/images/new-task.png" alt="New task sheet" width="220"><br><sub><b>New task</b><br>time, reminder, and color</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/week.png" alt="Week calendar" width="220"><br><sub><b>Week</b><br>time grid with a "now" line</sub></td>
    <td align="center"><img src="docs/images/month.png" alt="Month calendar" width="220"><br><sub><b>Month</b><br>tasks, notes, and habits at a glance</sub></td>
    <td align="center"><img src="docs/images/day-summary.png" alt="Day summary" width="220"><br><sub><b>Day summary</b><br>tap any day to review it</sub></td>
  </tr>
</table>

## Features

- **Daily note** with a single task list, a free-text field, and a habit strip.
- **Automatic carry-over.** Open tasks move to the next day. Moved tasks stay in the old note with a "rescheduled" mark, so the history is honest.
- **Habits** that are yes/no or have levels, with current streak, best streak, and a yearly view.
- **Calendar** with week and month views. Tap an empty slot to create a task.
- **Reminders** per task (5 min, 10 min, 15 min, 30 min, 1 hour, 1 day, or custom), recalculated when the task is edited or moved.
- **Light and dark themes** that follow the system.
- **Installable PWA** that opens offline from cache. Saving needs a connection.

## How it works

```
 iPhone (installed PWA)                         Supabase
┌──────────────────────┐   x-planner-key   ┌─────────────────────────────┐
│ React + Vite app     │ ────────────────▶ │ PostgREST + Row Level       │
│ service worker       │                   │ Security (key hash check)   │
│ Web Push subscription│                   ├─────────────────────────────┤
└──────────▲───────────┘                   │ pg_cron  ──▶ Edge Function  │
           │                               │ claim_due_tasks()           │
           │         Web Push (VAPID)      │ send-reminders              │
           └────────────────────────────── │                             │
                                           └─────────────────────────────┘
```

- **Access without accounts.** The app stores one long access key on the device and sends it in the `x-planner-key` header. The database keeps only a SHA-256 hash of it, and every Row Level Security policy compares against that hash. A wrong key does not raise an error, it just returns zero rows.
- **Reminders.** A scheduled job asks the database for tasks that are due (`claim_due_tasks()`), and an Edge Function sends a Web Push message signed with VAPID keys. Moving or editing a task recalculates its reminder time.
- **Secrets stay server-side.** The VAPID private key and the service role key live only in Edge Function secrets. The browser gets only the project URL, the publishable key, and the VAPID public key.

## Tech stack

| Area | Choice |
|---|---|
| App | React 19, TypeScript, Vite |
| PWA | `vite-plugin-pwa`, service worker, Web Push |
| Backend | Supabase: Postgres, RLS, `pg_cron`, Edge Functions |
| Tests | Vitest and Testing Library, Playwright for end-to-end |
| Design | Fraunces and Figtree, Lucide icons, raspberry accent `#A8406A`, light and dark tokens |

## Design principles

- **Minimal:** one accent color per screen, one soft shadow, nothing decorative.
- **Readable:** 17 px body text, matching iOS, and no text below 13 px.
- **Accessible:** WCAG 2.2 AA, with a text label, icon, or shape next to every color.
- **Calm:** warm paper tones in light mode and a warm plum in dark mode, never pure black.

## Run it yourself

You need Node.js and a Supabase project of your own.

1. Copy `.env.example` to `.env.local` and fill in your Supabase URL, publishable key, and VAPID public key.
2. Apply the SQL files in `supabase/migrations/` to your project.
3. Generate VAPID keys (`npx web-push generate-vapid-keys`) and a long random access key. Store the hash of the access key in the database.
4. Set the VAPID private key, the access key, and the service role key as **Edge Function secrets**. Never commit them.
5. Deploy `supabase/functions/send-reminders`.
6. Run the app:

```bash
npm install
npm run dev
```

Other scripts: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Project layout

```
src/            app code (features, lib, styles)
e2e/            Playwright end-to-end tests
supabase/       migrations, SQL tests, and the send-reminders Edge Function
scripts/        helper scripts (icons, RLS checks)
docs/images/    screenshots used in this README
```

## Security

- No secrets are committed. Keep `.env.local` out of git.
- Report a vulnerability through GitHub's private vulnerability reporting on this repository, not in a public issue.
