# Better-kp starter architecture

Better-kp is a personal attendance tracker for Christ students. The first release lets a student sign in, track classes by subject, see attendance totals, and estimate how many consecutive classes they need to attend to reach a target. Start with manual entry and synthetic development data. Treat 85% as an optional app target that students can change.

## Stack

| Layer | Choice |
| --- | --- |
| Android, iOS, and web | Expo, Expo Router, React Native, React Native Web, TypeScript. One responsive app and shared routes. |
| Authentication and database | Supabase Auth with email one-time codes, Postgres, and Row Level Security (RLS). Use `@supabase/supabase-js` with generated database types. |
| Development | npm lockfile, Supabase CLI for local migrations and seed data, Vitest for pure domain calculations, and GitHub Actions for lint, type checks, and tests. |
| Distribution | Expo web export on static hosting and EAS preview builds for mobile. Use separate Supabase projects for staging and production. |

Use the current stable Expo SDK when scaffolding and commit the lockfile. The first release uses Supabase directly from the app with the user's session. Add a server-side function only for workflows that need trusted credentials or coordination.

## Proposed repository layout

| Path | Responsibility |
| --- | --- |
| `src/app/` | Expo Router layouts, sign-in, dashboard, subject detail, and settings. |
| `src/features/attendance/` | Class editor, subject summaries, and Supabase queries. |
| `src/features/auth/` | Auth provider, sign-in flow, and platform-specific session storage. |
| `src/domain/attendance/` | Pure functions for counting, targets, and projections. |
| `src/lib/supabase/` | Typed client configuration and generated database types. |
| `supabase/migrations/` | Tables, constraints, indexes, grants, and policies. |
| `supabase/seed.sql` | Synthetic students, terms, and classes for local development. |
| `supabase/tests/` | Database constraints and account-isolation tests. |
| `.github/workflows/ci.yml` | Automated checks. |

## Attendance model

Use UUID primary keys and timestamps for creation and updates. Store scheduling timestamps as `timestamptz` and display them in `Asia/Kolkata`. Every app table has a non-null `student_id` referencing `auth.users.id`.

| Table | Fields and constraints |
| --- | --- |
| `student_settings` | `student_id` as primary key, `target_pct` integer from 1 to 100, default 85. |
| `terms` | `id`, `student_id`, `label`, `starts_on`, `ends_on`. End date must be on or after start date. Unique `(student_id, id)`. |
| `subjects` | `id`, `student_id`, `term_id`, `code`, `name`, optional `section`. Unique `(student_id, id)`. A composite foreign key `(student_id, term_id)` references the student's term. |
| `class_sessions` | `id`, `student_id`, `subject_id`, `starts_at`, `status`. The composite foreign key `(student_id, subject_id)` references the student's subject. Unique `(student_id, subject_id, starts_at)` prevents duplicate entries for the same period and supports idempotent imports later. |

Use the session status values `unmarked`, `present`, `absent`, and `cancelled`. Count present and absent sessions as held. Exclude cancelled and unmarked sessions, and display zero held sessions as “No attendance recorded.” Compute each subject's percentage from its counts. For an overall percentage, divide total present by total held across subjects. Compare the unrounded ratio with the target and round only for display.

For a target percentage T below 100, with P present out of H held, consecutive classes needed is max(0, ceil((T × H − 100 × P) / (100 − T))). At a target of 100%, past absences make the target unreachable by future attendance alone. Show any deadline-based projection only when future class dates for that subject are available. Confirm campus-specific rules for claims, exemptions, and weighting before implementing them.

## Authentication and data boundaries

- Supabase email verification identifies the Better-kp account. The app does not use Christ portal passwords, cookies, or tokens. Evaluate automatic updates later through an institution-approved integration with student consent.
- Enable RLS before granting app access. Give the authenticated role only the operations required by the app. Use `student_id = (select auth.uid())` in read and delete policies and as the write check for insert and update. Updates also need the ownership predicate on existing rows. Grant anonymous users no access to attendance tables. Composite foreign keys prevent references to another student's term or subject.
- Treat client route guards as navigation. The database remains responsible for authorization. Keep each signed-in user's cache separate, clear it on sign-out, and avoid logging email codes, tokens, and attendance payloads. Use a platform session adapter and test restoration and sign-out on native and web.
- Put only the Supabase project URL and publishable key in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. They are visible in client builds. Commit placeholder values in `.env.example`, ignore local environment files, and keep any future privileged keys in managed server or CI secrets. Keep real student records out of seeds and fixtures.
- Verify in database tests that account A cannot read, create, change, or delete rows owned by account B, that ownership cannot be reassigned, and that cross-account foreign keys and anonymous access are rejected.

## Implementation milestones

| Order | Work | Done when |
| --- | --- | --- |
| 1 | Scaffold Expo and Supabase. Add the lockfile, placeholder environment template, local startup instructions, and CI. | A clean checkout runs on Android and web, the database resets locally, and CI passes. Smoke-test iOS before distributing an iOS build. |
| 2 | Add schema, RLS, synthetic seed data, and email-code sign-in. | Two test accounts can sign in and only access their own data. Sign-out clears account state and database isolation tests pass. |
| 3 | Build a vertical slice for term and subject creation and manual class marking. | A student can mark and correct a class on mobile, see the change on web, and save without creating a duplicate period. |
| 4 | Add per-subject and overall attendance, target settings, and projections. | Tests cover empty data, cancelled classes, already-met targets, and an unreachable 100% target. |
| 5 | Release a staging preview. | Check sign-in, account isolation, and the attendance workflow on Android, iOS, and mobile and desktop browsers. |

References: [Expo and Supabase](https://docs.expo.dev/guides/using-supabase/), [Expo Router authentication](https://docs.expo.dev/router/advanced/authentication/), [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
