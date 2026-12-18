# TiiBnTick Go — frontend

Web app for **TiiBnTick Go**: customers send parcels, couriers deliver them. Next.js 16 (App Router), React 19,
Tailwind v4, Vitest. It talks to the TiiBnTick Core through a same-origin gateway (`/api/core-gateway/*`), and signs
people in with Yowyob One ID (SSO).

Go and Freelancer are **two ways of finding a courier for a parcel**, not two kinds of account:

| Mode | Core pricing mode | What happens |
|------|-------------------|--------------|
| Go | fixed price (`POST /api/delivery-needs`) | the TiiBnTick grid sets the price, nearby couriers answer "I'm in" |
| Freelancer | quote request (`POST /api/announcements`) | each courier proposes a price, the customer picks one |

## Run it

```bash
npm install
cp .env.example .env.local      # then fill the credentials (never commit them)
npm run dev                     # http://localhost:3020  (the port declared as the SSO redirect URI)
npm test                        # unit + contract tests
npm run build && npm start      # production build
```

Environment variables are documented in `.env.example`. Credentials live only in git-ignored env files.

## Routes

| Route | Purpose |
|-------|---------|
| `/` | landing page |
| `/login`, `/register`, `/auth/callback` | sign-in (Yowyob One ID) |
| `/send-parcel` | **Send a parcel** wizard (`?mode=go` or `?mode=freelancer` preselects the mode) |
| `/user` | customer space (announcements, deliveries, wallet, invoices, support…) |
| `/freelancer` | courier space |
| `/delivery/[id]/tracking`, `/delivery/[id]/rating` | live tracking and rating |
| `/mediator` | mediator workspace |
| `/subscriptions` | plans |
| `/legal/*` | terms, notice, privacy, cookies |

Old addresses (French names, the three former shipment wizards) redirect permanently to the new ones. `/admin` is
not part of this app any more: the administration platform lives in **Entry**, and `/admin` redirects to
`ADMIN_CONSOLE_URL`.

## Code map

- `app/` routes · `components/` UI (`ui/` primitives, `shell/` app shell, `send/` wizard) · `services/` Core clients
- `lib/send/` parcel model, validation, Core payloads (nested `AddressDTO`), submission and tracking-code resolution
- `lib/client/` request activity registry (slow-request loader), query hook, clipboard helper
- `locales/{fr,en}.json` messages (same keys in both languages; `tests/i18nCatalogGuard.test.ts` enforces it)
- `docs/` integration notes (SSO, Core gaps, event wiring)

## Design system

Follows the Entry "paper" theme: warm paper background, ink text, one orange accent, Instrument Sans / Instrument
Serif / JetBrains Mono, light and dark. Tokens are CSS variables in `app/globals.css`; components use the token names
(`bg-paper`, `text-ink`, `border-line`, `text-accent-strong`…), never raw colours. Every read has loading, error with
retry, empty and no-result states; every write shows a busy button and keeps the inputs on failure and is never
replayed automatically; any request longer than 5 s shows the "parcel on its way" loader.

## Tracking codes

A tracking code is the **parcel's** code, assigned by the Core when the announcement is created. The UI never invents
one: if the Core has not returned it yet, the success screen says so. Wherever a code is displayed it is a `CopyCode`
button ("Copy" is always visible, then "Copied").
