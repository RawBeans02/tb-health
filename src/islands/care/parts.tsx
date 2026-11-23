// Small drawing parts My care and My patients share (phase D, DB28). No style attribute is ever
// rendered: a bar's width and the weight bars' heights are set through CSSOM once the element
// exists (docs/PLAN.md:40; the CSP allows no inline style).
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** Sets a style property through CSSOM once the element exists: no style attribute in the HTML. */
export function useStyle(ref: RefObject<HTMLElement | null>, property: 'width' | 'height', value: string | undefined) {
  useLayoutEffect(() => {
    if (ref.current && value !== undefined) ref.current.style[property] = value;
  }, [value]);
}

/** The weight trend (MC:183): each bar's height through CSSOM. */
export function Spark({ heights }: { heights: string[] }) {
  return (
    <span class="c-spark" aria-hidden="true">
      {heights.map((height, i) => (
        <SparkBar height={height} key={i} />
      ))}
    </span>
  );
}

function SparkBar({ height }: { height: string }) {
  const bar = useRef<HTMLSpanElement>(null);
  useStyle(bar, 'height', height);
  return <span ref={bar} />;
}

/** A progress bar (MC:147; DR:113), its fill's width through CSSOM. */
export function Bar({ pct }: { pct: number }) {
  const fill = useRef<HTMLSpanElement>(null);
  useStyle(fill, 'width', `${pct}%`);
  return (
    <span class="c-bar" aria-hidden="true">
      <span ref={fill} />
    </span>
  );
}
