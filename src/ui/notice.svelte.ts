/** One short message at a time, at the bottom of the screen and read aloud. */
export const notice = $state({ text: '', id: 0 });

let timer: ReturnType<typeof setTimeout> | undefined;

export function notify(text: string, ms = 4500): void {
  clearTimeout(timer);
  notice.text = text;
  notice.id++;
  timer = setTimeout(() => (notice.text = ''), ms);
}

/** Takes the message away: what it said no longer holds. */
export function clearNotice(): void {
  clearTimeout(timer);
  notice.text = '';
}
