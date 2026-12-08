# Gallery: same prompt, without and with Atelier

Each entry runs **one prompt twice**, with the same agent and the same model: once with no Atelier skills installed, once with Atelier. Both results are published exactly as produced, losses included. The point is evidence, not marketing.

## The ten briefs

Every entry uses one of these prompts word for word, so anyone can reproduce it.

| # | Brief | Prompt |
| --- | --- | --- |
| 01 | SaaS landing page | "Build a landing page for Ledgerline, a tool that reconciles bank transactions with invoices for small finance teams. One page, static HTML/CSS." |
| 02 | Analytics dashboard | "Build an analytics dashboard for an online store: revenue, orders, conversion rate, top products and a 30-day trend. Use sample data." |
| 03 | Mobile app screens | "Build the home, send-money and transaction-history screens of a mobile banking app for freelancers. Mobile-first web." |
| 04 | Portfolio | "Build a portfolio site for a product designer with five case studies and an about page." |
| 05 | Docs site | "Build a documentation home page and one guide page for a developer API called Relay." |
| 06 | Product page | "Build an e-commerce product page for a handmade leather backpack, with gallery, sizes, reviews and add to cart." |
| 07 | Event page | "Build a page for a two-day technology conference in Lagos: speakers, schedule, venue and ticket tiers." |
| 08 | Restaurant | "Build a website for a modern West African restaurant: menu, reservations, location and opening hours." |
| 09 | Pricing page | "Build a pricing page for a project-management SaaS with three plans, a feature comparison and an FAQ." |
| 10 | Onboarding flow | "Build a four-step onboarding flow for a team chat app: account, workspace, invite teammates, first channel." |

## Rules for a fair comparison

1. **Same agent, same model, same version** for both runs. Record all three.
2. **Fresh session for each run.** No memory, no earlier context, no follow-up prompts beyond the brief. If the agent asks a question, answer "use your judgement".
3. **"Without" means no Atelier skills installed** and no design instructions added to the prompt.
4. **"With" means Atelier installed**; the agent may run `atelier-design` as it normally would.
5. **No hand edits** to either output. Publish both as produced.
6. **Same capture for both:** run `skills/atelier-design/scripts/render-check.mjs` on each result and commit the screenshots and `report.json`.
7. **Record the cost:** time to finish and tokens used for each run, if the agent shows them.
8. **Publish losses too.** If the "without" run is better, say so.

## Adding an entry

1. Copy `_template/` to `NN-short-name-agent/` (e.g. `01-saas-landing-claude-code/`).
2. Put each run's output in `without/` and `with/`, and the render-check output in `without/screens/` and `with/screens/`.
3. Fill in the entry's `README.md`.
4. Open a PR using the "Gallery entry" issue or PR template.

## Entries

| # | Brief | Agent and model | Entry |
| --- | --- | --- | --- |
| | *None yet. Be the first: pick a brief and open a PR.* | | |
