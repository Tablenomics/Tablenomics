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

## Your weekly work (in the Supabase dashboard)

- **Set a client's plan.** Go to Table Editor > `households`, find the client's row, and set `tier` to `free`, `savings` or `coaching`. Set `since` to the date billing started. The app then shows the plan as "Set by Tablenomics", and the monthly review uses the fee ($10 a month, or $100 a year shown as $8.33 a month). Billing is set in the app (`billing`: `month` or `year`). The `snapshot` column is no longer used (the paid Snapshot was retired on Dec 15, 2026).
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

## Engagement (for you, and for clinicians)

Clients on the Coaching plan sync a weekly engagement record (`data->'eng'`), with counts only: active days, which of the 4 weekly steps were done (pick dinners, shop the list, load the receipt, log 3 dinners), how many dinners were logged, and views. No food or health details. To see it for every client, run this in the SQL editor:

```sql
select h.user_id, h.tier, h.since, w.key as week,
       jsonb_array_length(w.value->'days')            as active_days,
       (w.value->>'meals')::int + (w.value->>'shop')::int + (w.value->>'receipt')::int
         + case when (w.value->>'logs')::int >= 3 then 1 else 0 end as steps_done,
       (w.value->>'logs')::int                         as dinners_logged
from public.households h, jsonb_each(h.data->'eng') w
order by h.user_id, week desc;
```

Clients can also copy a plain-text summary from Profile → Plan & account → "Copy summary for your care team".
