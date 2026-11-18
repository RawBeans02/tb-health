// Reads a stylesheet's custom properties: the :root rule outside any @media (the light values)
// and the :root rule inside its prefers-color-scheme: dark @media (the dark ones). Used for
// tokens.css and v8's theme.css: design/v8/design_handoff_tb_ph/prototype/theme.css since the
// design v3 drop (step 15.2, V7, V25). readRules reads design v3's own theme.css (step 17).
import { readFileSync } from 'node:fs';

export type Tokens = Record<string, string>;

function declarations(body: string): Tokens {
  return Object.fromEntries([...body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

/** The one :root rule in `css`, or an error naming `where`. */
function root(css: string, where: string): Tokens {
  const rules = [...css.matchAll(/:root\s*\{([^}]*)\}/g)];
  if (rules.length !== 1) throw new Error(`${where}: ${rules.length} :root rules, expected 1`);
  return declarations(rules[0][1]);
}

/**
 * Every style rule's custom properties, by its selector (whitespace collapsed), prefixed with the
 * at-rules around it when it sits in any (`@media (prefers-color-scheme: dark) :root`). Rules
 * with the same key merge in source order, later over earlier, as the cascade would. For design
 * v3's theme.css (design/v8/theme.css), which has a :root rule a theme, so readTokens can't read
 * it (step 17).
 */
export function readRules(file: string): Map<string, Tokens> {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map<string, Tokens>();
  const open: string[] = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      open.push(css.slice(from, i).trim().replace(/\s+/g, ' '));
      from = i + 1;
    } else if (css[i] === '}') {
      const prelude = open.pop();
      if (prelude === undefined) throw new Error(`${file}: an unmatched }`);
      if (!prelude.startsWith('@')) {
        const key = [...open, prelude].join(' ');
        rules.set(key, { ...rules.get(key), ...declarations(`${css.slice(from, i)};`) });
      }
      from = i + 1;
    }
  }
  if (open.length) throw new Error(`${file}: ${open.length} unclosed blocks`);
  return rules;
}

export function readTokens(file: string): { light: Tokens; dark: Tokens; darkQuery: string } {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // Each top-level @media rule's query and body (braces counted), and what's left outside them.
  const media: { query: string; body: string }[] = [];
  let outside = '';
  let at = 0;
  for (const m of css.matchAll(/@media([^{]+)\{/g)) {
    if (m.index < at) continue; // inside the last one
    let depth = 1;
    let end = m.index + m[0].length;
    for (; end < css.length && depth; end++) depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0;
    outside += css.slice(at, m.index);
    media.push({ query: m[1].trim(), body: css.slice(m.index + m[0].length, end - 1) });
    at = end;
  }
  outside += css.slice(at);
  const darks = media.filter((m) => /prefers-color-scheme:\s*dark/.test(m.query));
  if (darks.length !== 1) throw new Error(`${file}: ${darks.length} prefers-color-scheme: dark rules, expected 1`);
  return { light: root(outside, `${file} (light)`), dark: root(darks[0].body, `${file} (dark)`), darkQuery: darks[0].query };
}

/** A style rule: its file, its selectors, the at-rules around it (outermost first) and its declarations. */
export type StyleRule = { file: string; selectors: string[]; at: string[]; decls: [string, string][] };

/**
 * A stylesheet's style rules, braces counted (src/styles has no nesting inside rules and no braces
 * in strings), with whitespace collapsed: the shape phone-feel.test.ts reads (step 17).
 */
export function styleRules(file: string): StyleRule[] {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: StyleRule[] = [];
  const open: string[] = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      open.push(css.slice(from, i).trim().replace(/\s+/g, ' '));
      from = i + 1;
    } else if (css[i] === '}') {
      const prelude = open.pop();
      if (prelude === undefined) throw new Error(`${file}: an unmatched }`);
      if (!prelude.startsWith('@')) {
        const decls = css
          .slice(from, i)
          .split(';')
          .map((d) => d.trim().replace(/\s+/g, ' '))
          .filter(Boolean)
          .map((d): [string, string] => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);
        rules.push({ file, selectors: prelude.split(',').map((s) => s.trim()), at: open.filter((p) => p.startsWith('@')), decls });
      }
      from = i + 1;
    }
  }
  if (open.length) throw new Error(`${file}: ${open.length} unclosed blocks`);
  return rules;
}
