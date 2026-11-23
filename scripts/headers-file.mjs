// dist/_headers as Cloudflare Pages and Netlify read it, for scripts/serve-dist.mjs: a path
// pattern (`*` matches anything), then its headers indented below. Every matching rule applies,
// and a header two rules set is joined with a comma, as Cloudflare does. A "! Name" line drops
// that header as set by the rules above it, as Cloudflare's own syntax does: a care build's
// _headers uses it for My patients' camera (src/lib/headers.ts; phase D, DB27).

/**
 * The headers `_headers` (its text) gives one path.
 * @param {string} text
 * @param {string} urlPath
 * @returns {Record<string, string>}
 */
export function headersFor(text, urlPath) {
  /** @type {Record<string, string>} */
  const out = {};
  let applies = false;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      applies = new RegExp(`^${pattern}$`).test(urlPath);
    } else if (applies) {
      const entry = line.trim();
      if (entry.startsWith('!')) {
        const drop = entry.slice(1).trim().toLowerCase();
        for (const name of Object.keys(out)) if (name.toLowerCase() === drop) delete out[name];
        continue;
      }
      const colon = entry.indexOf(':');
      if (colon < 1) continue;
      const name = entry.slice(0, colon).trim();
      const value = entry.slice(colon + 1).trim();
      out[name] = out[name] ? `${out[name]}, ${value}` : value;
    }
  }
  return out;
}
