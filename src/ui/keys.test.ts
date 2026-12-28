import { describe, expect, it } from 'vitest';

import { isTyping, navKey, stepTo, type Around } from './keys';

/** An element as far as the keys read it: its tag, its type, and which selectors it is inside of. */
function el(tagName: string, inside: readonly string[] = [], type?: string): EventTarget {
  return { tagName, type, closest: (selector: string) => (selector.split(',').some((part) => inside.includes(part.trim())) ? {} : null) } as unknown as EventTarget;
}
const PAGE: Around = { dialog: false, scrolls: false };
function press(key: string, more: Partial<KeyboardEvent> = {}, page: Around = PAGE): ReturnType<typeof navKey> {
  return navKey({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, defaultPrevented: false, target: el('BODY'), ...more }, page);
}

describe('the keys that go through moves', () => {
  it('are the same everywhere: arrows, Home and End, space', () => {
    expect(press('ArrowLeft')?.step).toBe('back');
    expect(press('ArrowRight')?.step).toBe('forward');
    expect(press('ArrowUp')?.step).toBe('start');
    expect(press('Home')?.step).toBe('start');
    expect(press('ArrowDown')?.step).toBe('end');
    expect(press('End')?.step).toBe('end');
    expect(press(' ')?.step).toBe('toggle');
    expect(press('a')).toBeNull();
    expect(press('Enter')).toBeNull();
  });

  it('with Maiusc are for the second board; with Ctrl, Alt or Cmd are not ours', () => {
    expect(press('ArrowLeft', { shiftKey: true })).toMatchObject({ step: 'back', second: true });
    expect(press(' ', { shiftKey: true })).toMatchObject({ step: 'toggle', second: true });
    expect(press('ArrowLeft')?.second).toBe(false);
    expect(press('ArrowLeft', { ctrlKey: true })).toBeNull();
    expect(press('ArrowLeft', { altKey: true })).toBeNull();
    expect(press('ArrowLeft', { metaKey: true })).toBeNull();
  });

  it('do nothing while something is being typed', () => {
    expect(press('ArrowLeft', { target: el('INPUT', [], 'text') })).toBeNull();
    expect(press('ArrowLeft', { target: el('INPUT') })).toBeNull();
    expect(press(' ', { target: el('TEXTAREA') })).toBeNull();
    expect(press('Home', { target: el('TEXTAREA') })).toBeNull();
    expect(press('ArrowDown', { target: el('SELECT') })).toBeNull();
    expect(press('ArrowLeft', { target: { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget })).toBeNull();
    // A checkbox is not a place where one types.
    expect(press('ArrowLeft', { target: el('INPUT', [], 'checkbox') })?.step).toBe('back');
    expect(isTyping(null)).toBe(false);
  });

  it('are left to what already uses them: a choice among options, a board reached with Tab, a key somebody took', () => {
    expect(press('ArrowRight', { target: el('BUTTON', ['[role=radiogroup]']) })).toBeNull();
    expect(press('ArrowRight', { target: el('DIV', ['[data-keys]']) })).toBeNull();
    expect(press('ArrowUp', { target: el('BUTTON', ['.cb-promo']) })).toBeNull();
    expect(press('ArrowRight', { target: el('INPUT', ['input[type=range]'], 'range') })).toBeNull();
    // The line of the game in Rivedi is a slider without keys of its own.
    expect(press('End', { target: el('DIV', ['[role=slider]']) })?.step).toBe('end');
    // A board that was clicked, not reached with Tab: the arrows are still the moves'.
    expect(press('ArrowRight', { target: el('DIV', ['.cb']) })?.step).toBe('forward');
    expect(press('ArrowLeft', { defaultPrevented: true })).toBeNull();
  });

  it('space presses the button that has the focus, and plays only from elsewhere', () => {
    expect(press(' ', { target: el('BUTTON', ['button']) })).toBeNull();
    expect(press(' ', { target: el('A', ['a']) })).toBeNull();
    expect(press(' ', { target: el('P') })?.step).toBe('toggle');
    // With Maiusc it stops the second board from wherever the focus is: also from the button that started it.
    expect(press(' ', { shiftKey: true, target: el('BUTTON', ['button']) })).toMatchObject({ step: 'toggle', second: true });
    // The arrows work from a button too.
    expect(press('ArrowLeft', { target: el('BUTTON', ['button']) })?.step).toBe('back');
  });

  it('where the page scrolls, up and down scroll it', () => {
    const phone: Around = { dialog: false, scrolls: true };
    expect(press('ArrowUp', {}, phone)).toBeNull();
    expect(press('ArrowDown', {}, phone)).toBeNull();
    expect(press('ArrowLeft', {}, phone)?.step).toBe('back');
    expect(press('Home', {}, phone)?.step).toBe('start');
  });

  it('a window that is open keeps its keys', () => {
    expect(press('ArrowLeft', {}, { dialog: true, scrolls: false })).toBeNull();
    expect(press(' ', {}, { dialog: true, scrolls: false })).toBeNull();
  });

  it('a key held down says so: the moves go by without an animation each', () => {
    expect(press('ArrowRight', { repeat: true })?.held).toBe(true);
    expect(press('ArrowRight')?.held).toBe(false);
  });

  it('a step never leaves the moves there are', () => {
    expect(stepTo('back', 0, 0, 10)).toBe(0);
    expect(stepTo('back', -1, -1, 10)).toBe(-1);
    expect(stepTo('forward', 10, 0, 10)).toBe(10);
    expect(stepTo('forward', 3, 0, 10)).toBe(4);
    expect(stepTo('start', 7, 0, 10)).toBe(0);
    expect(stepTo('end', 7, 0, 10)).toBe(10);
  });
});
