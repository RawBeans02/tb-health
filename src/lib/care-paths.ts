// My care's addresses (MY-CARE-PLAN 2.4, N10): the API, /care and /fil/care, and everything
// under them. CARE_PATH is for builds with My care (TBPH_CARE=true) only: the service worker's
// network-only rule (src/sw-care-first.ts) and its tests. CARE_PAGE is the tab's and nav's
// address (src/lib/nav.ts), rendered only in a care build. No browser code on the public site
// imports this file.
export const CARE_PATH = /^\/(?:api|(?:fil\/)?care)(?:\/|$)/;

/** My care's page, in English: never one of i18n.ts's ROUTES, which the sitemap and precache list. */
export const CARE_PAGE = '/care';

/** My patients, a health worker's page (phase D; N10), in English: as CARE_PAGE, never one of ROUTES. */
export const CARE_PATIENTS_PAGE = '/care/patients';

/** My care's offline page, in English (MY-CARE-PLAN 6.4): precached in a care build only, and
    served by the service worker at a care page's address when the network fails. */
export const CARE_OFFLINE_PAGE = '/care/offline';
