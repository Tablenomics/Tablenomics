# Accounts setup (Supabase)

Accounts stay off until `config.js` is filled in. Until then the app works as before, with everything kept on the device.

## One-time setup (about 20 minutes)

1. **Create the project.** Sign up at supabase.com and create a project named `tablenomics`. Pick the US East region and save the database password in your password manager.
2. **Create the tables.** Go to SQL Editor > New query, paste all of `schema.sql`, and click Run. It's safe to run again.
3. **Set the sign-in links.** Go to Authentication > URL Configuration:
   - Site URL: `https://tablenomics.app`
   - Redirect URLs: add `https://tablenomics.app/**`
4. **Turn on email links.** Go to Authentication > Sign In / Providers > Email and leave Email on. Clients sign in with a link sent to their email, with no password.
5. **Set up sending email before real clients.** Supabase's built-in email only sends a few messages an hour and is meant for testing. Go to Authentication > Emails > SMTP Settings and connect a sender, such as your hello@tablenomics.app mailbox or a service like Resend.
6. **Connect the app.** Go to Project Settings > API, copy the Project URL and the `anon` `public` key, and paste them into `config.js`. Never paste the `service_role` key anywhere in the app.

## Your weekly coach work (in the Supabase dashboard)

- **Set a client's plan.** Go to Table Editor > `households`, find the client's row, and set `tier` to `snapshot`, `app`, `appyr` or `coached`. Set `since` to the date billing started. The app then shows the plan as "Set by your coach", and the monthly review uses that fee.
- **Record Snapshot findings.** Put them in `snapshot` as JSON, for example `{"date":"2027-01-08","opps":640,"target":55,"notes":"Stop & Shop is 60% of spending\nParty costs ran $180"}`. `opps` is dollars a year, and `target` is dollars a month. If `opps` is under 300, the app shows the Snapshot as free under the guarantee.
- **Check receipts within 48 hours.** Go to Table Editor > `receipts` and filter for `status = waiting`. The photo is in Storage > `receipts` > the client's folder, at the path in `photo_path`. When you're done:
  - set `status` to `checked`
  - set `found` to the dollars of price errors and missed deals
  - add a short `coach_note` if you like

  The check time is recorded automatically, and `found` counts toward the client's monthly review.

Find a client's email with this query in SQL Editor:

```sql
select h.user_id, u.email, h.tier, h.since, h.updated_at
from public.households h join auth.users u on u.id = h.user_id
order by h.updated_at desc;
```

Receipts waiting longest:

```sql
select u.email, r.store, r.total, r.purchased_on, r.created_at, r.photo_path
from public.receipts r join auth.users u on u.id = r.user_id
where r.status = 'waiting' order by r.created_at;
```

## What's stored

| Stored in the account | Stays on the device only |
|---|---|
| Purchases, receipts and photos, stores and where their data comes from, savings, vault, goals, budget, monthly card totals, zip code, plan, number of adults and kids | Names and photos of household members, health focus, allergies, health numbers (weight, blood pressure, A1C), food standards, foods to avoid or like, pantry and usual items, imported store exports and event tags (the Household view) |
