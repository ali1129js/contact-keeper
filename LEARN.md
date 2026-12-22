# LEARN.md — Contact Keeper

A developer guide to the `contact-keeper` full-stack TypeScript monorepo: Express + Mongoose API, Vercel serverless entry, React + Vite client, JSON import, and CSV export.

## Repository layout

- **Serverless entry (Vercel):** [api/index.ts](api/index.ts) bridges Vercel HTTP requests to the Express app in [server/src/serverless.ts](server/src/serverless.ts).
- **Backend (`server/`):**
  - App & bootstrap: [server/src/app.ts](server/src/app.ts), [server/src/index.ts](server/src/index.ts), [server/src/db.ts](server/src/db.ts), [server/src/env.ts](server/src/env.ts), [server/src/loadDotenv.ts](server/src/loadDotenv.ts).
  - Models & validation: [server/src/models/User.ts](server/src/models/User.ts), [server/src/models/Contact.ts](server/src/models/Contact.ts), [server/src/schemas.ts](server/src/schemas.ts).
  - Middleware: [server/src/middleware/auth.ts](server/src/middleware/auth.ts), [server/src/middleware/validate.ts](server/src/middleware/validate.ts).
  - Routes: [server/src/routes/auth.ts](server/src/routes/auth.ts), [server/src/routes/contacts.ts](server/src/routes/contacts.ts), [server/src/routes/cron.ts](server/src/routes/cron.ts).
  - Local scripts: [server/src/scripts/seed.ts](server/src/scripts/seed.ts), [server/src/scripts/demo.ts](server/src/scripts/demo.ts).
- **Frontend (`client/`):**
  - Entry, context & pages: [client/src/main.tsx](client/src/main.tsx), [client/src/App.tsx](client/src/App.tsx), [client/src/context/AuthContext.tsx](client/src/context/AuthContext.tsx), [client/src/pages/Home.tsx](client/src/pages/Home.tsx), [client/src/pages/AuthForm.tsx](client/src/pages/AuthForm.tsx), [client/src/pages/About.tsx](client/src/pages/About.tsx).
  - Components: [client/src/components/Navbar.tsx](client/src/components/Navbar.tsx), [client/src/components/ContactForm.tsx](client/src/components/ContactForm.tsx), [client/src/components/ContactItem.tsx](client/src/components/ContactItem.tsx), [client/src/components/ContactFilter.tsx](client/src/components/ContactFilter.tsx), [client/src/components/ConfirmDialog.tsx](client/src/components/ConfirmDialog.tsx), [client/src/components/ThemeSwitcher.tsx](client/src/components/ThemeSwitcher.tsx).
  - Client helpers & theme: [client/src/lib/api.ts](client/src/lib/api.ts), [client/src/lib/types.ts](client/src/lib/types.ts), [client/src/lib/contactLinks.ts](client/src/lib/contactLinks.ts), [client/src/lib/downloadJson.ts](client/src/lib/downloadJson.ts), [client/src/theme/theme.ts](client/src/theme/theme.ts), [client/src/theme/colors.ts](client/src/theme/colors.ts), [client/src/styles.css](client/src/styles.css).

## Import & export workflows

- **JSON contact import (CK-10):** [client/src/lib/importContacts.ts](client/src/lib/importContacts.ts) validates uploaded JSON contacts, deduplicates against existing records, and previews changes inside [client/src/components/ImportContactsButton.tsx](client/src/components/ImportContactsButton.tsx).
- **CSV contact export (CK-11):** [client/src/lib/exportContactsCsv.ts](client/src/lib/exportContactsCsv.ts) serializes contacts client-side with RFC-4180 quoting and spreadsheet formula neutralization, wired into [client/src/components/ExportContactsButton.tsx](client/src/components/ExportContactsButton.tsx).

## Environment variables

Environment configuration is validated by [server/src/env.ts](server/src/env.ts) (see [.env.example](.env.example) for the template; never commit real `.env` files):

- `MONGODB_URI` — MongoDB connection string (local or Atlas).
- `JWT_SECRET` — signing secret (at least 32 characters).
- `JWT_EXPIRES_IN` — token lifetime (e.g. `7d`).
- `PORT` — local Express server port (default `5000`).
- `CLIENT_ORIGIN` — allowed CORS origin for the Vite client.

## Running checks & tests

```bash
npm run typecheck  # typecheck both server and client workspaces
npm test           # run server Vitest suite + client Vitest suite
npm run build      # build server and client workspaces
```

Key client tests:
- [client/src/lib/importContacts.test.ts](client/src/lib/importContacts.test.ts) & [client/src/components/ImportContactsButton.test.tsx](client/src/components/ImportContactsButton.test.tsx)
- [client/src/lib/exportContactsCsv.test.ts](client/src/lib/exportContactsCsv.test.ts) & [client/src/components/ExportContactsButton.test.tsx](client/src/components/ExportContactsButton.test.tsx)
- [client/src/components/ContactForm.test.tsx](client/src/components/ContactForm.test.tsx), [client/src/components/ContactItem.test.tsx](client/src/components/ContactItem.test.tsx), [client/src/components/ContactFilter.test.ts](client/src/components/ContactFilter.test.ts), [client/src/pages/AuthForm.test.tsx](client/src/pages/AuthForm.test.tsx)
- [client/src/theme/colors.test.ts](client/src/theme/colors.test.ts), [client/src/theme/noflash.test.ts](client/src/theme/noflash.test.ts), [client/src/components/ThemeSwitcher.test.tsx](client/src/components/ThemeSwitcher.test.tsx)
