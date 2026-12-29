/** Commands listed by Ctrl+K. Games and openings join this list when they exist. */
export interface Command {
  readonly id: string;
  readonly title: string;
  /** Group shown beside the title. */
  readonly group: string;
  /** Keyboard shortcut, if the command has one. */
  readonly keys?: string;
  /** Other words it is found by, never shown: the name Lichess gives an opening that is shown in Italian. */
  readonly also?: string;
  readonly run: () => void;
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Keeps the commands that contain every word typed, ignoring case and accents. */
export function filterCommands<T extends { title: string; group: string; also?: string }>(commands: readonly T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...commands];
  return commands.filter((c) => {
    const text = plain(`${c.title} ${c.group} ${c.also ?? ''}`);
    return words.every((w) => text.includes(w));
  });
}

/** Things found only when something is typed (games, opponents, openings): a few of each. */
export interface Shelf<T> {
  readonly items: readonly T[];
  readonly max: number;
}

/** The commands that match, then what each shelf has that matches. With nothing typed, the commands alone. */
export function search<T extends { title: string; group: string; also?: string }>(base: readonly T[], shelves: readonly Shelf<T>[], query: string): T[] {
  const found = filterCommands(base, query);
  if (query.trim() === '') return found;
  return [...found, ...shelves.flatMap((shelf) => filterCommands(shelf.items, query).slice(0, shelf.max))];
}
