/** Commands listed by Ctrl+K. Games and openings join this list when they exist. */
export interface Command {
  readonly id: string;
  readonly title: string;
  /** Group shown beside the title. */
  readonly group: string;
  /** Keyboard shortcut, if the command has one. */
  readonly keys?: string;
  readonly run: () => void;
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Keeps the commands that contain every word typed, ignoring case and accents. */
export function filterCommands<T extends { title: string; group: string }>(commands: readonly T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...commands];
  return commands.filter((c) => {
    const text = plain(`${c.title} ${c.group}`);
    return words.every((w) => text.includes(w));
  });
}
