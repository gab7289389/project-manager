# Security lockdown: rollout steps

Do these in order. Steps 1 and 2 are safe to do while the old app is still running.

## 1. Create your login accounts (Supabase)
1. Supabase → **Authentication → Users → Add user → Create new user**.
2. Enter your email and a strong password and tick **Auto Confirm User**. Repeat for your co-owner.
3. Supabase → **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up".

## 2. Add the webhook secret (Resend + Vercel)
1. Resend → **Webhooks** → open each webhook (delivery events, and inbound email if you use it) → copy its **Signing secret** (starts `whsec_`).
2. Vercel → project → **Settings → Environment Variables** → add `RESEND_WEBHOOK_SECRET`.
   If you have two webhooks, paste both separated by a comma: `whsec_aaa,whsec_bbb`.

## 3. Merge the pull request
Vercel deploys it. You'll now see an email + password sign-in screen. Sign in with the account from step 1.
(The app still works with the old database rules at this point, so there's no downtime.)

## 4. Run the database lockdown
1. Supabase → **SQL Editor → New query**.
2. Paste all of `supabase/migrations/20261215000000_security_lockdown.sql` and click **Run**.
3. The last result lists the storage policies. Anything other than the three "Team members ..." policies that allows `anon` or `public` to insert, update or delete should be removed in **Storage → Policies**.

## 4b. Turn on accounts and roles
Same as step 4, with `supabase/migrations/20261215010000_accounts_and_roles.sql`.
Everyone who already has a login becomes an **admin**. From then on:
- New people are invited on the **Team** page (email + role) before their login is created.
  Supabase refuses to create a login for an email that hasn't been invited.
- Roles: Admin, Shooter (photo + video), Photo editor, Video editor, Floor plan editor.
  Only admins can open the main app for now; the other roles see a "coming soon" page until their dashboards are built.
- **Switch off** on the Team page signs that person out everywhere and stops them signing back in. **Switch on** undoes it.

## 5. Check it worked
- Signed in: projects load, you can upload a file, and "Send to Client" sends.
- Open an old client download link in a private window: files still download.
- Open the app in a private window without signing in: you only see the sign-in screen.

## Adding a team member later
Run `supabase/migrations/20261215020000_create_logins_from_app.sql` once (same as step 4). Then:
1. In the app, open **Team** → **Add someone**: email, name, role. A temporary password is filled in for you.
2. Send them the email and temporary password. The first time they sign in, they choose their own password.
**Reset password** on the Team page gives someone a new temporary password if they forget theirs.
