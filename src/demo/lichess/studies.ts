/** Studies: created, listed, exported and edited as on Lichess, in memory. */
import { bad, json, notFound, type Chapter, type SampleAnswer, type SampleMe, type SampleState, type Study } from './types';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const MAX_CHAPTERS = 64;

export class SampleStudies {
  constructor(
    private readonly me: SampleMe,
    private readonly state: SampleState,
  ) {}

  private id(): string {
    // Eight characters, always different, always the same sequence.
    let n = ++this.state.serial * 2654435761;
    let id = '';
    for (let i = 0; i < 8; i++) {
      id += ALPHABET[Math.abs(n) % ALPHABET.length];
      n = Math.floor(n / ALPHABET.length) + this.state.serial * 7919 + i;
    }
    return id;
  }

  find(id: string): Study | undefined {
    return this.state.studies.find((study) => study.id === id);
  }

  /** `POST /api/study` */
  create(form: URLSearchParams, now: number): SampleAnswer {
    const name = form.get('name') ?? '';
    if (name.length < 2 || name.length > 100) return bad('name: Invalid');
    for (const field of ['visibility', 'computer', 'explorer', 'cloneable', 'shareable', 'chat']) if (!form.get(field)) return bad(`${field}: This field is required`);
    const study: Study = { id: this.id(), name, createdAt: now, updatedAt: now, chapters: [{ id: this.id(), name: 'Chapter 1', orientation: 'white', moves: '' }] };
    this.state.studies.push(study);
    return json({ id: study.id });
  }

  /** `GET /api/study/by/{username}` */
  list(username: string): SampleAnswer {
    if (username.toLowerCase() !== this.me.id) return { status: 200, lines: [] };
    return { status: 200, lines: this.state.studies.map((s) => ({ id: s.id, name: s.name, createdAt: s.createdAt, updatedAt: s.updatedAt })) };
  }

  /** `GET /api/study/{id}.pgn` */
  pgn(id: string): SampleAnswer {
    const study = this.find(id);
    if (!study) return notFound();
    const date = new Date(study.updatedAt).toISOString();
    const chapter = (c: Chapter): string =>
      [
        `[Event "${study.name}: ${c.name}"]`,
        `[Date "${date.slice(0, 10).replace(/-/g, '.')}"]`,
        '[Result "*"]',
        '[Variant "Standard"]',
        '[ECO "?"]',
        '[Opening "?"]',
        `[StudyName "${study.name}"]`,
        `[ChapterName "${c.name}"]`,
        `[ChapterURL "https://lichess.org/study/${study.id}/${c.id}"]`,
        `[Annotator "https://lichess.org/@/${this.me.name}"]`,
        `[UTCDate "${date.slice(0, 10).replace(/-/g, '.')}"]`,
        `[UTCTime "${date.slice(11, 19)}"]`,
        `[Orientation "${c.orientation}"]`,
        '',
        `${c.moves ? `${c.moves} ` : ''}*`,
      ].join('\n');
    return { status: 200, text: `${study.chapters.map(chapter).join('\n\n\n')}\n`, type: 'application/x-chess-pgn', headers: { 'Last-Modified': new Date(study.updatedAt).toUTCString() } };
  }

  /** `POST /api/study/{id}/import-pgn`: one new chapter per game in the PGN. */
  importPgn(id: string, form: URLSearchParams, now: number): SampleAnswer {
    const study = this.find(id);
    if (!study) return notFound();
    const pgn = form.get('pgn');
    if (!pgn?.trim()) return bad('pgn: This field is required');
    const games = pgn.split(/\n\s*\n\s*\n/).filter((text) => text.trim());
    if (study.chapters.length + games.length > MAX_CHAPTERS) return bad(`A study can contain at most ${MAX_CHAPTERS} chapters`);
    const chapters = games.map((text, i) => {
      const tag = (name: string): string | undefined => new RegExp(`\\[${name} "([^"]*)"\\]`).exec(text)?.[1];
      const moves = text
        .replace(/\[[^\]]*\]\s*/g, '')
        .replace(/\s+(\*|1-0|0-1|1\/2-1\/2)\s*$/, '')
        .trim();
      const chapter: Chapter = { id: this.id(), name: (games.length === 1 && form.get('name')) || tag('ChapterName') || tag('Event') || `Chapter ${study.chapters.length + i + 1}`, orientation: form.get('orientation') === 'black' ? 'black' : 'white', moves };
      return chapter;
    });
    study.chapters.push(...chapters);
    study.updatedAt = now;
    return json({ chapters: chapters.map((c) => ({ id: c.id, name: c.name, players: [{ name: null }, { name: null }], status: '*' })), error: null });
  }

  /** `POST /api/study/{id}/{chapterId}/moves`: replaces the moves of a chapter. */
  setMoves(id: string, chapterId: string, form: URLSearchParams, now: number): SampleAnswer {
    const chapter = this.find(id)?.chapters.find((c) => c.id === chapterId);
    const pgn = form.get('pgn');
    if (!chapter || pgn === null) return bad('Bad request');
    chapter.moves = pgn
      .replace(/\[[^\]]*\]\s*/g, '')
      .replace(/\s+(\*|1-0|0-1|1\/2-1\/2)\s*$/, '')
      .trim();
    this.find(id)!.updatedAt = now;
    return { status: 204 };
  }

  /** `DELETE /api/study/{id}/{chapterId}` */
  remove(id: string, chapterId: string, now: number): SampleAnswer {
    const study = this.find(id);
    if (!study?.chapters.some((c) => c.id === chapterId)) return notFound();
    study.chapters = study.chapters.filter((c) => c.id !== chapterId);
    // A study always has a chapter.
    if (study.chapters.length === 0) study.chapters.push({ id: this.id(), name: 'Chapter 1', orientation: 'white', moves: '' });
    study.updatedAt = now;
    return { status: 204 };
  }
}
