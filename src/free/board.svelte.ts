/**
 * The free board, as it stands: the line, where one is in it, which side is
 * at the bottom, and whether Stockfish looks. It lives here and not in the
 * screen, so that leaving the section (or being shut out of it by a game)
 * loses nothing, and it is kept in this browser between two visits.
 */
import type { NormalMove } from 'chessops/types';

import { EMPTY, FRESH, played, sanitize, type Kept, type Line } from './line';

const KEY = 'scacchi:libera';

function load(): Kept {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? sanitize(JSON.parse(saved)) : FRESH;
  } catch {
    return FRESH;
  }
}

export const free: { line: Line; at: number; orientation: 'white' | 'black'; engine: boolean } = $state({ ...load() });

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ line: free.line, at: free.at, orientation: free.orientation, engine: free.engine }));
  } catch {
    // Private window, or no room: the board lasts as long as the page.
  }
}

/** A move made on the board, with `free.at` moves shown. */
export function makeMove(move: NormalMove): void {
  const next = played(free.line, free.at, move);
  free.line = next.line;
  free.at = next.at;
  save();
}

export function goTo(at: number): void {
  free.at = Math.max(0, Math.min(free.line.ucis.length, at));
  save();
}

/** Another position or another game takes the place of what was there. */
export function openLine(line: Line, at = line.ucis.length): void {
  free.line = line;
  free.at = Math.max(0, Math.min(line.ucis.length, at));
  save();
}

export const clearBoard = (): void => openLine(EMPTY, 0);

export function flip(): void {
  free.orientation = free.orientation === 'white' ? 'black' : 'white';
  save();
}

export function setEngine(on: boolean): void {
  free.engine = on;
  save();
}
