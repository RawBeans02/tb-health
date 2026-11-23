// My care's rule for the service worker (MY-CARE-PLAN 6.4, T11), in builds with TBPH_CARE=true
// only. scripts/build-sw.mjs then bundles src/sw-care.ts, which runs this module before
// src/sw.ts, so a public build's sw.js doesn't change.
//   The API, My care's pages and their Filipino twins always go to the network and are never
//   stored: Workbox takes the first route that matches, and this one is registered before
//   sw.ts's page route. Its routes take GET only, so writes pass straight through, as before.
//   Offline, a care page shows My care's offline page in its language (6.4; W15, MC2), which a
//   care build precaches: no record, no answer from the API. The API's own requests just fail.
import { matchPrecache } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import { CARE_OFFLINE_PAGE, CARE_PATH } from './lib/care-paths.ts';
import { langOf, toLang } from './lib/i18n.ts';

registerRoute(
  ({ url, sameOrigin }) => sameOrigin && CARE_PATH.test(url.pathname),
  new NetworkOnly({
    plugins: [
      {
        handlerDidError: async ({ request }) =>
          request.mode === 'navigate' ? ((await matchPrecache(toLang(CARE_OFFLINE_PAGE, langOf(new URL(request.url).pathname)))) ?? undefined) : undefined,
      },
    ],
  }),
);
