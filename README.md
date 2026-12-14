# Zensely

Marketing software. This repo is the Next.js app.

## Setup

```bash
npm install
cp .env.example .env.local
```

Set these in `.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL` — the project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — the publishable key

Then:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without those two variables the login and auth pages still render, and every other route redirects to `/login`.

## Scripts

- `npm run dev` — development server
- `npm run build` — production build (also the type check)
- `npm run lint` — ESLint
