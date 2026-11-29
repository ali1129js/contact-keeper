# Learning notes

Short explanations of the ideas this project actually uses, and why they matter. Each one points at a file.

## JWT bearer tokens

After a successful register or login the API returns a JWT, not a session cookie. The token is signed with `JWT_SECRET` and the payload is only a `sub` (the user id). Contact routes go through `requireAuth`, which checks the `Authorization: Bearer` header, verifies the signature, and then loads only that user's contacts. The secret never ships in the repo: production reads it from the environment (`env.ts` requires at least 32 characters), and `npm run demo` generates a fresh one with `randomBytes` for that process only.

See `signToken` and `requireAuth` in `server/src/middleware/auth.ts`.

## Zod at the boundary

Request bodies and environment variables are untrusted. Zod schemas in `server/src/schemas.ts` and `server/src/env.ts` parse them before any database work. Invalid input becomes a 400 with `{ errors: [{ field, msg }] }` instead of a crash or a half-written document. The JWT payload is checked the same way after `jwt.verify`, so a well-signed token with the wrong shape is still rejected.

See `server/src/schemas.ts`, `server/src/env.ts` and `payloadSchema` in `server/src/middleware/auth.ts`.

## `npm run demo`

A full MongoDB install is not required to try the app. `npm run demo` starts `MongoMemoryServer`, seeds the fictional user `demo@example.com` and a handful of made-up contacts, then serves the API and the Vite client. The JWT secret is random for that run, and the in-memory database disappears when you stop the process. That is why the README login works without a `.env` file.

See `server/src/scripts/demo.ts` and `server/src/scripts/seed.ts`.

## Pagination on the contact list

`GET /api/contacts` used to return every contact in one array. A real account can outgrow that, so the route now takes `limit` and `offset` and answers with `{ contacts, total, limit, offset }`. Invalid query values are a 400, not a surprise page of everything. The sort is still newest first, so "page two" is the next slice of the same list, not a new query.

The client loads five contacts at a time, shows a count (`3 of 6 contacts`), and offers **Load more** while `contacts.length < total`. Adding or deleting a contact updates the loaded list and the total without refetching the first page. The demo seed is still six fictional contacts; five plus one remaining is enough to see the second page.

See `parsePage` in `server/src/routes/contacts.ts` and `Home` in `client/src/pages/Home.tsx`.

## JSON export of your contacts

`GET /api/contacts` is paged, so a client-side download of the loaded list would miss anything still on later pages. `GET /api/contacts/export` is also authenticated and still scoped to `req.userId`, but it returns every matching contact in one versioned file: `{ version: 1, exportedAt, contacts }`. The items are portable fields only (name, optional email and phone, type, timestamps). Database ids and the owning user are left out, so the file is a copy you can keep, not a dump of the database.

The route only reads. It does not call the demo-reset cron or change any documents. Another user's token gets that user's list, or an empty `contacts` array, never yours. The home screen **Export JSON** button downloads `contact-keeper-export.json` from this endpoint.

See `buildContactExport` and `GET /export` in `server/src/routes/contacts.ts`, `contactExportSchema` in `server/src/schemas.ts`, and `ExportContactsButton` in `client/src/components/ExportContactsButton.tsx`.
The README contact-list shots (Graphite as the main screenshot, plus Khaki and Midnight) were taken against `npm run demo` with the fictional seed data, not live user contacts.
