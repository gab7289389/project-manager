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

## 5. Check it worked
- Signed in: projects load, you can upload a file, and "Send to Client" sends.
- Open an old client download link in a private window: files still download.
- Open the app in a private window without signing in: you only see the sign-in screen.

## Adding a team member later
Create their account (step 1), then run in the SQL Editor:
```sql
INSERT INTO team_members (user_id)
SELECT id FROM auth.users WHERE email = 'their@email.com';
```
