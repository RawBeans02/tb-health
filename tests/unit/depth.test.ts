// Step 17, design v3's depth (docs/step-17-design-v3.md, call 8; HANDOFF.md, "Design v3";
// design/v8/theme.css): the white groups' card shadow, read from the stylesheets.
// tests/e2e/depth.spec.ts checks what a browser computes.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { styleRules, type StyleRule } from './css-tokens.ts';

const STYLES = readdirSync('src/styles').filter((f) => f.endsWith('.css')).map((f) => join('src', 'styles', f));
const RULES = STYLES.flatMap(styleRules);
const value = (r: StyleRule, property: string) => r.decls.filter(([p]) => p === property).map(([, v]) => v);
const where = (r: StyleRule) => `${r.file}: ${r.selectors.join(', ')}${r.at.length ? ` in ${r.at.join(' ')}` : ''}`;

describe('card depth (design v3: every white group gets --card-shadow; call 8)', () => {
  // A white group: the group radius on a surface fill (README's grouped list, About's cards, Data's
  // panels, Learn's figures and contents, Places' filters, empty state and map frame, Install's
  // status). The prototypes give every one the shadow, and nothing else has it: not the controls,
  // the discs, the sheets or the glass.
  const white = RULES.filter((r) => value(r, 'border-radius').includes('var(--radius-group)') && value(r, 'background').includes('var(--surface)'));

  it('finds the nine white groups', () => {
    expect(white.map((r) => r.selectors.join(', ')).sort()).toEqual(['.about-card', '.empty-panel', '.fig', '.filters-panel', '.group', '.install-done', '.map-frame', '.panel', '.toc-wide']);
  });

  it('every white group carries the card shadow, and nothing else does', () => {
    expect(white.filter((r) => !value(r, 'box-shadow').includes('var(--card-shadow)')).map(where)).toEqual([]);
    const shadowed = RULES.filter((r) => r.decls.some(([p, v]) => p === 'box-shadow' && v.includes('--card-shadow')));
    expect(shadowed.filter((r) => !white.includes(r)).map(where)).toEqual([]);
  });

  it('print has no card shadow: a page prints flat, as before design v3', () => {
    const print = RULES.filter((r) => r.at.includes('@media print') && r.selectors.includes(':root'));
    expect(print.flatMap((r) => value(r, '--card-shadow'))).toEqual(['none']);
  });
});
