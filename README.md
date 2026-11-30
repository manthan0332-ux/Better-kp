# Better-kp

A personal attendance tracker for Christ students on Android, iOS, and web. Track classes by subject, correct attendance marks, and see how many consecutive classes you need to reach your target.

## Run the demo

Use Node.js 22 or later.

```sh
npm ci
npm run web
```

Choose **Try demo** to explore the tracker with sample classes. Demo changes reset when you exit or reload. For phones, run `npm start` and open the project with a development build or a compatible Expo Go client. Use `npm run android` or `npm run ios` for a local emulator or simulator.

## Enable student accounts

1. Create a Supabase project. Apply [the attendance migration](supabase/migrations/20261130000100_attendance.sql) using the SQL Editor or the linked Supabase CLI.
2. In Supabase Authentication, enable email sign-in and set the Magic Link email template to include the one-time code using `{{ .Token }}`. Set up SMTP for real users. Supabase's built-in email delivery is for development.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key from Supabase. Restart Expo. Both values ship in the client. Keep privileged keys in server-side secrets.
4. Sign in with an email address and the code it receives. Create a term and subject before marking classes. Attendance saved to the same account is available on mobile and web. Use **Refresh** on another device to fetch recent changes.

Christ portal credentials are never requested. The current release uses manual attendance entry and excludes unmarked and cancelled periods from attendance percentages.

## Verify and build

```sh
npm test
npm run typecheck
npm run build:web
```

The web build is written to `dist/`. Set the two public Supabase values in the build environment to enable sign-in. For platform and data decisions, see the [starter architecture](docs/architecture.md).
