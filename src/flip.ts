import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

const MOVING = '.tile, .group-header, .section-tab';
const TIMING = { id: 'flip', duration: 180, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };

const flipOf = (element: Element) => element.getAnimations().find((animation) => animation.id === TIMING.id);

/** Elements still sliding pass under the pointer; they are not drop targets yet. */
export const isSliding = (element: Element) => flipOf(element) !== undefined;

/**
 * Slides tiles, headings and tabs to their new place after a reorder. Call the
 * returned function right before the state change. Only transforms animate, and
 * only for elements on screen, so a move costs one layout however long the wall is.
 *
 * While `dragging`, lists never get shorter: a section that gave up a tile would
 * otherwise pull everything below it out from under the pointer.
 */
export function useFlip(root: RefObject<HTMLElement | null>, dragging: boolean): () => void {
  const before = useRef<Map<Element, DOMRect> | null>(null);

  useLayoutEffect(() => {
    if (!root.current) return;
    const first = before.current;
    before.current = null;
    if (!dragging) {
      for (const list of root.current.querySelectorAll<HTMLElement>('.tiles')) list.style.minHeight = '';
    }
    if (!first) return;
    const elements = [...root.current.querySelectorAll(MOVING)].filter((element) => first.has(element));
    for (const element of elements) flipOf(element)?.cancel();
    const moves = elements.map((element) => ({ element, from: first.get(element)!, to: element.getBoundingClientRect() }));
    const onScreen = (rect: DOMRect) => rect.bottom > 0 && rect.top < innerHeight;
    for (const { element, from, to } of moves) {
      const x = from.left - to.left;
      const y = from.top - to.top;
      if ((!x && !y) || (!onScreen(from) && !onScreen(to))) continue;
      element.animate({ transform: [`translate(${x}px, ${y}px)`, 'none'] }, TIMING);
    }
  });

  return () => {
    if (!root.current) return;
    const lists = [...root.current.querySelectorAll<HTMLElement>('.tiles')];
    const heights = lists.map((list) => list.offsetHeight);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      before.current = new Map([...root.current.querySelectorAll(MOVING)].map((element) => [element, element.getBoundingClientRect()]));
    }
    lists.forEach((list, i) => { list.style.minHeight = `${heights[i]}px`; });
  };
}
