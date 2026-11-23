// The service worker of builds with My care (TBPH_CARE=true, MY-CARE-PLAN 2.5, 6.4): My care's
// rule first, then the public site's worker, src/sw.ts, unchanged. Imports run in this order.
import './sw-care-first.ts';
import './sw.ts';
