// The place page (README:213–220), ported from Place.dc.html. Prerendered once per place and
// language (Q6) and hydrated for the actions. Its links carry only id and stop (Q4a); the
// stop motif is CSS keyed on html[data-stop], set before paint. A distance shows only from a
// typed `near` that matches a known city or province, never from GPS (Q4b), and none from a
// place in the clinic's own town (V40).
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { care } from '../content/care.ts';
import type { place as placeStrings } from '../content/place.ts';
import { fill } from '../content/types.ts';
import { copyForSakay } from '../lib/core/clipboard.ts';
import { SERVICES, type Place } from '../lib/core/facility.ts';
import { distanceLabel, fromCompact, km, matchPlace, type GazBase } from '../lib/core/geo.ts';
import { directionsUrl } from '../lib/core/links.ts';
import { phoneChunks } from '../lib/core/phone.ts';
import { inTypedTown, resolveOrigin } from '../lib/core/route.ts';
import { formatDate } from '../lib/format-date.ts';
import { href, type Lang } from '../lib/i18n.ts';
import { accrPassed, placeDataNote, sectorLine } from '../lib/place-details.ts';
import { Chip, InfoLine, SectorBadge, statusLabel } from '../ui/parts.tsx';

export type PlaceStrings = Record<keyof typeof care | keyof typeof placeStrings | 'nav_home', string>;

/** A phone field exactly as listed, each number kept whole: lines break only between numbers (step 15.4). */
function PhoneText({ value }: { value: string }) {
  return (
    <>
      {phoneChunks(value).map((chunk, i) => (
        <Fragment key={i}>
          <span class="phone-number">{chunk.text}</span>
          {chunk.gap || <wbr />}
        </Fragment>
      ))}
    </>
  );
}

interface Props {
  place: Place;
  lang: Lang;
  t: PlaceStrings;
  /** Hours, phone, region, accreditation date (placeDetails): at build time, or by the offline shell. */
  details: readonly { label: string; value: string }[];
  sample: boolean;
}

export default function PlaceDetails({ place: p, lang, t, details, sample }: Props) {
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  const [distance, setDistance] = useState('');
  // V39: decided in the browser, as the page is built ahead of time. Without JavaScript the
  // note doesn't show, and the date still does.
  const [passed, setPassed] = useState(false);

  useEffect(() => setPassed(accrPassed(p.accr, new Date())), []);

  // Q4b: a distance only from a typed `near` that the gazetteer knows.
  useEffect(() => {
    const near = new URLSearchParams(location.search).get('near')?.slice(0, 100);
    if (!near || p.lat === null || p.lng === null) return;
    fetch('/data/gazetteer.json')
      .then((response) => (response.ok ? (response.json() as Promise<GazBase[]>) : Promise.reject(new Error(String(response.status)))))
      .then((entries) => {
        const gaz = fromCompact(entries);
        const g = matchPlace(near, gaz);
        // V40: none from a typed place in the clinic's own town, which the line under the name names.
        // The town as Home and Find care take one from `near`: from the matched place's label.
        if (g && inTypedTown(resolveOrigin({ text: g.label, gps: null, myLocation: [] }, gaz), p)) return;
        const label = g ? distanceLabel(km(g, { lat: p.lat!, lng: p.lng! }), false) : null;
        if (label) setDistance(fill(t.about, { km: label.km }));
      })
      .catch(() => {
        // No distance; nothing else depends on it.
      });
  }, []);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(''), 8000);
    return () => clearTimeout(id);
  }, [copied]);

  // Back to the route: the route lives in Home's address, so going back restores it. Only
  // when the reader came from Home's route; otherwise the link is labelled and goes home (B18).
  function fromRoute(): boolean {
    if (history.length < 2) return false;
    try {
      const from = new URL(document.referrer);
      return from.origin === location.origin && (from.pathname === '/' || from.pathname === '/fil');
    } catch {
      return false; // no usable referrer
    }
  }

  useEffect(() => {
    const html = document.documentElement;
    if (html.hasAttribute('data-stop') && !fromRoute()) html.setAttribute('data-back', 'home');
  }, []);

  function onBack(event: MouseEvent) {
    if (!document.documentElement.hasAttribute('data-stop') || !fromRoute()) return;
    event.preventDefault();
    history.back();
  }

  const services = SERVICES.filter((k) => p.svc[k] !== 'no');

  return (
    <div class="place">
      <a class="back-link" href={href('home', lang)} onClick={onBack}>
        <span aria-hidden="true">‹</span>
        <span class="back-label back-label--home">{t.nav_home}</span>
        <span class="back-label back-label--route">{t.backRoute}</span>
      </a>

      <div class="offline-line">
        <InfoLine role="status">{t.offlinePlace}</InfoLine>
      </div>

      <div class="stop-panel">
        {[1, 2, 3].map((n) => (
          <p key={n} class="stop-label" data-n={n}>
            {fill(t.stopOf, { n: String(n), m: '3' })}
          </p>
        ))}
        <div class="motif" aria-hidden="true">
          <span class="motif-track" />
          <span class="motif-fill" />
          {SERVICES.map((k, i) => (
            <span key={k} class="motif-step" data-n={i + 1}>
              <span class="motif-disc">{i + 1}</span>
              <span class="motif-name">{t[`svc_${k}`]}</span>
            </span>
          ))}
        </div>
      </div>

      <div class="place-head">
        <h1 class="place-name">{p.name}</h1>
        <div class="place-meta">
          {distance && <span class="place-dist">{distance}</span>}
          <SectorBadge gov={p.gov} label={sectorLine(p, t)} />
        </div>
        <p class="place-address">{p.address}</p>
      </div>

      <div class="place-actions">
        <a class="btn btn--primary place-commute" href={directionsUrl(p, 'transit')} target="_blank" rel="noopener" aria-label={`${t.commute}: ${p.name}`}>
          {t.commute}
        </a>
        <div class="place-more">
          <a class="btn btn--soft btn--md" href={directionsUrl(p, 'walking')} target="_blank" rel="noopener" aria-label={`${t.walk}: ${p.name}`}>
            {t.walk}
          </a>
          <a class="btn btn--soft btn--md" href={directionsUrl(p, 'driving')} target="_blank" rel="noopener" aria-label={`${t.drive}: ${p.name}`}>
            {t.drive}
          </a>
          <button type="button" class="btn btn--soft btn--md place-sakay" onClick={() => copyForSakay(p.address).then((ok) => setCopied(ok ? 'ok' : 'fail'))}>
            {t.sakay}
          </button>
        </div>
        {p.tel && (
          <a class="place-call" href={p.tel} aria-label={`${t.call}: ${p.name}, ${p.first}`}>
            {t.call}
          </a>
        )}
        <p class="place-copied" role="status">
          {copied === 'ok' ? t.copied : copied === 'fail' ? `${t.copyFail} ${p.address}` : ''}
        </p>
      </div>

      <section class="place-section" aria-labelledby="svc-h">
        <h2 id="svc-h" class="h2">
          {t.services}
        </h2>
        <ul class="group inset-group" role="list">
          {services.map((k) => (
            <li key={k}>
              <div class="service-row">
                <span class="service-name">{t[`svc_${k}`]}</span>
                <Chip status={p.svc[k]} label={statusLabel(t, p.svc[k])} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section class="place-section" aria-labelledby="det-h">
        <h2 id="det-h" class="h2">
          {t.details}
        </h2>
        <dl class="group inset-group">
          {details.map((d) => (
            <div key={d.label} class="detail-row">
              <dt>{d.label}</dt>
              <dd>{d.label === t.phoneLabel ? <PhoneText value={d.value} /> : d.value}</dd>
            </div>
          ))}
        </dl>
        {/* Right under "Accreditation until", the last row; outside the <dl>, which takes only rows. */}
        {passed && <p class="footnote accr-passed">{fill(t.accrPassed, { date: formatDate(p.accr, lang) })}</p>}
      </section>

      <div class="footnotes">
        <p>{t.rule}</p>
        {sample && <p>{t.approxPins}</p>}
        <p>{placeDataNote(p, t)}</p>
      </div>

      <ul class="group install-entry" role="list">
        <li>
          <a class="install-row" href={href('install', lang)}>
            <span>{t.install}</span>
            <span class="link-row-chevron" aria-hidden="true">
              ›
            </span>
          </a>
        </li>
      </ul>
    </div>
  );
}

