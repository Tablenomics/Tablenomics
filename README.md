# Tablenomics

**Know where every grocery dollar goes, and keep more of it.**

Tablenomics brings a household's spending from every store into one private dashboard, compiles this week's sales with recommendations, plans meals and the list, and verifies savings against receipts. Plans: Household Snapshot, the Tablenomics App, and Coached Savings.

- Try it: [tablenomics.app](https://tablenomics.app)
- Android: coming to Google Play (beta testing now)
- Contact: hello@tablenomics.app

Works without an account, with everything kept on the phone. Signing in saves spending, receipts and savings to your account. Health and allergy details always stay on the phone. No ads.

---

**In this repository:** the web app (`index.html`), accounts (`account.js`, `config.js`, and `supabase/` for the database setup and coach how-to), store prices (`prices.js`, updated every Wednesday and Friday), and the safety checks that run before prices are published (`tools/check_prices.py`). The site is hosted on Netlify and publishes automatically from this repository.
