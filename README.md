# Bombay Halai Memon Jamat

A private membership portal for family trees, member applications, and Jamat updates.

## What is included

- Member sign-in with registration number and password.
- Private family-tree browsing with tree, vertical, and horizontal layouts.
- Administrator-managed member account provisioning.
- Admin review and approval, with unique registration numbers assigned by the database.
- Admin publishing for announcements, events, and opportunities.
- Supabase row-level security so member records and family links are not publicly searchable.

## Demo mode

Set `NEXT_PUBLIC_DEMO_MODE=true` to let users enter a sample membership number without signing in. The demo uses fictional, in-code family records only and does not query Supabase; try `DEMO-000001` through `DEMO-000005`. Do not use this mode to share real member data. Set it to `false` (or remove it) for password-protected member access.

## Connect Supabase

1. Enable phone/password authentication in Supabase. Members sign in with their registration number and password; the portal resolves the number to the member's primary phone in `member_contacts` before authenticating. In **Authentication → Users**, create an Auth user for each approved member using that exact verified primary phone number and a unique temporary password. Do not reuse a shared password; deliver each temporary password privately. Administrators must also have an Auth user and a row in `jamat_admins`.
2. Run `supabase/migrations/20261126102000_membership_foundation.sql`, then `supabase/migrations/20261126105000_password_authentication.sql`, in that order, using the Supabase SQL Editor.
3. Add a `.env.local` file:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
   SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
   ```

   The publishable key is intended for browser use. The service-role key is required by server-side sign-in and password-change routes. Never prefix it with `NEXT_PUBLIC_` or expose it in browser code.

4. Import verified member records and phone contacts into `members` and `member_contacts`. Keep each registration number unique, use E.164 phone numbers (for example `+923001234567`), and mark one contact as primary for each member.
5. Add known parent-child links to `family_relationships`. Do not infer relationships from names or similar registration numbers.
6. Promote trusted administrator accounts by inserting their authenticated user IDs into `jamat_admins`. For example:

   ```sql
   insert into public.jamat_admins (user_id)
   select id from auth.users where phone = '+923001234567';
   ```

7. Start the app with `npm run dev`. First sign-in requires changing the unique temporary password to a new password of at least 12 characters. Password recovery is currently administrator-managed through Supabase Auth; users should contact an administrator if they forget their password.

Online self-service applications are temporarily paused while accounts are provisioned by administrators. Existing pending applications remain available in the admin desk. After approving a member, create their Auth user with the exact primary phone from `member_contacts` and a unique temporary password. Approval generates a registration number from a database sequence and adds only parent links whose registration numbers exist. Members can see the connected family branch associated with their authenticated phone; administrators can manage all records.
