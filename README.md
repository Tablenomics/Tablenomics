# Tablenomics

**Healthy family dinners planned around this week's grocery sales and your budget.**

Answer five quick questions, and Tablenomics plans 7 dinners and a shopping list from the current sales at Stop & Shop, ALDI and Target in Rhode Island.

- Try it: [tablenomics.app](https://tablenomics.app)
- Android: coming to Google Play (beta testing now)
- Contact: hello@tablenomics.app

No account, no ads. Your information stays on your phone, except when you choose to scan a shelf or use the mic (see the [privacy policy](https://tablenomics.app/privacy.html)).

---

**In this repository:** the web app (`index.html`), Current stock, shelf scanning and the voice list (`home.js`, with `netlify/functions/scan.mjs` reading the photos; needs `ANTHROPIC_API_KEY` in Netlify), receipts and household photos (`receipts.js`, all kept on the phone), store prices (`prices.js`, updated every Wednesday and Friday), and the safety checks that run before prices are published (`tools/check_prices.py`). The site is hosted on Netlify and publishes automatically from this repository.
