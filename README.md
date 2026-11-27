This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Admin access

Admin access is temporarily disabled with `ADMIN_ACCESS_ENABLED=false` in `.env.local`.
To re-enable it, set `ADMIN_ACCESS_ENABLED=true` in the server environment (or `.env.local` locally), then restart the Next.js server. Set the same variable in the hosting environment when needed. An unset value also disables Admin access.

Open /admin and sign in with a Supabase email and password. Every Supabase account that can sign in receives the same portfolio management permissions. The app uses the signed-in user's session for Admin database and Storage operations.

Production management is repaired by [the consolidated reconciliation migration](supabase/migrations/20261126180000_production_repair.sql). Public signup and anonymous sign-ins are disabled; email/password authentication remains enabled. Provision new users manually in Authentication > Users. A profile, custom role or approval flag is never required. Anonymous Auth identities cannot manage data.

Do not replay the three earlier migration files against Production: they describe an unapplied historical chain with incompatible grants and policy assumptions. Only the consolidated repair is recorded as applied.

The Admin uses the existing SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY environment variables. Existing development preview files and browser palettes can still be read as fallbacks. Admin Save Changes now publishes to the shared Supabase settings and requires a valid session.

The public site continues to serve signed URLs for published media from the private bucket. Selected Work retains its bundled covers until a replacement is published. The carousel, booking portrait, and videos retain their configured and bundled fallbacks.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


