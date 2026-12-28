/**
 * Plain maps and sets, for what is built once and then only read or
 * replaced whole (a count, an index): nothing follows their changes, so
 * they need not be the reactive kind.
 */
export const mapOf = <K, V>(entries: Iterable<readonly [K, V]> = []): Map<K, V> => new Map(entries);
export const setOf = <T>(values: Iterable<T> = []): Set<T> => new Set(values);
