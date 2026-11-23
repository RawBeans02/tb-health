// The Worker's entry (MY-CARE-PLAN 2.4): the API's routes and the account library, joined.
// Wrangler bundles it, for a deploy and for the local API tests (tests/api); Astro never sees it.
import { accountsFor } from './accounts.ts';
import { makeApp } from './app.ts';
import { ROUTES } from './routes/index.ts';

export default makeApp(ROUTES, accountsFor);
