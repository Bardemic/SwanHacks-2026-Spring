# 003 - User Profile Enrichment

## What was done

### Database Schema (packages/server/src/db/schema.ts)
Added 4 new tables for user profile enrichment, all with cascade delete on user FK:

- **profile** — 1:1 with user. Fields: bio, linkedinUrl, githubUrl, portfolioUrl, gpa, location. Uses upsert pattern (created on first save).
- **education** — 1:many with user. Fields: school (required), degree, fieldOfStudy, startYear, endYear. Years are text fields since students usually list just years.
- **experience** — 1:many with user. Fields: company (required), title (required), description, startDate, endDate, isCurrent. Dates are text (e.g. "Jun 2024") since that's how resumes work.
- **project** — 1:many with user. Fields: name (required), description, url, technologies (comma-separated text).

All IDs use `crypto.randomUUID()` via Drizzle's `$defaultFn`. Schema was pushed to Postgres via `db:push`.

### Auth Middleware (packages/server/src/trpc.ts)
- `createContext` now extracts the better-auth session from request headers using `fromNodeHeaders` from `better-auth/node` + `auth.api.getSession()`
- Added `protectedProcedure` — tRPC middleware that checks `ctx.user` and throws `UNAUTHORIZED` if missing. Narrows the context type so downstream handlers get a guaranteed `user` and `session`.
- `publicProcedure` still exists for unauthenticated endpoints (like search).

### User Routes (packages/server/src/routes/user.ts)
Complete rewrite. 11 endpoints, all using `protectedProcedure`:

| Endpoint | Type | What it does |
|----------|------|-------------|
| `getProfile` | query | Returns profile + education[] + experience[] + projects[] for the authenticated user |
| `updateProfile` | mutation | Upserts bio, links, GPA, location |
| `addEducation` | mutation | Creates education entry |
| `updateEducation` | mutation | Updates education (ownership verified) |
| `deleteEducation` | mutation | Deletes education (ownership verified) |
| `addExperience` | mutation | Creates experience entry |
| `updateExperience` | mutation | Updates experience (ownership verified) |
| `deleteExperience` | mutation | Deletes experience (ownership verified) |
| `addProject` | mutation | Creates project entry |
| `updateProject` | mutation | Updates project (ownership verified) |
| `deleteProject` | mutation | Deletes project (ownership verified) |

All update/delete operations use `and(eq(table.id, id), eq(table.userId, ctx.user.id))` to prevent users from modifying other users' data.

### Frontend (packages/web)
- **Profile.tsx** — Rebuilt as orchestrator. Fetches all enrichment data via `trpc.user.getProfile`, renders header + 4 section components.
- **ProfileAbout.tsx** — View/edit for bio, location, GPA, LinkedIn/GitHub/Portfolio URLs. Toggle between display and edit mode.
- **EducationSection.tsx** — List education entries with add/edit/delete. Inline forms.
- **ExperienceSection.tsx** — List experience entries with add/edit/delete. Inline forms with "I currently work here" checkbox.
- **ProjectsSection.tsx** — List projects with add/edit/delete. Technologies shown as comma-split tags.
- **profileStyles.ts** — Shared style constants (inputStyle, cardStyle, buttons) to avoid duplication.

All components use `useTRPC()` + `useQuery`/`useMutation` from tanstack-react-query. Mutations invalidate the `getProfile` query on success for instant UI updates.

## Key decisions

- **Separate `profile` table** (not extending `user`): The `user` table is managed by better-auth. Adding columns to it could cause conflicts with better-auth's internal operations. A separate 1:1 `profile` table is cleaner.
- **Text for dates/years**: Students list "2022 - 2026" or "Jun 2024 - Present" on resumes. Text fields are simpler than timestamps and match the use case.
- **Technologies as comma-separated text**: Simpler than a join table or array column. Can be parsed later when the outreach AI needs structured data.
- **No resume upload yet**: R2 is installed but resume upload was left for a separate pass — it needs file upload handling, presigned URLs, etc. Not blocking for MVP.

## Verified working
- Server boots cleanly with new schema + auth middleware
- Vite build succeeds (148 modules, zero new errors)
- TypeScript compiles with no new errors (pre-existing scraper errors unchanged)
- Schema pushed to Postgres

## Next steps
- Wire up R2 for resume upload (S3 client already installed as a dependency)
- Improve search results (return multiple people, richer profile data)
- Build the cold outreach message writing page (the core product feature)
- Consider adding react-router paths for search results and outreach compose

## Blockers
- None. Profile enrichment is functional end-to-end.
