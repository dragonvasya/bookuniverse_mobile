import { themeGroups } from './intellectual-map.js';
import { bookKey } from './book-library.js';

// Both distributions include the small themes hidden on the sky.
export function compareMaps(own, other) {
    const mine = themeGroups(own);
    const theirs = themeGroups(other);
    if (!mine.length || !theirs.length) return null;
    const rows = new Map();
    for (const [key, groups] of [
        ['mine', mine],
        ['theirs', theirs],
    ]) {
        for (const { name, share } of groups) {
            if (!rows.has(name)) rows.set(name, { name, mine: 0, theirs: 0 });
            rows.get(name)[key] = share;
        }
    }
    const themes = [...rows.values()].sort((a, b) => b.mine + b.theirs - (a.mine + a.theirs));
    const keys = new Set(mine.flatMap((group) => group.books.map((entry) => entry.key)));
    return {
        themes,
        overlap: themes.reduce((sum, row) => sum + Math.min(row.mine, row.theirs), 0),
        common: other.filter((book) => keys.has(bookKey(book))),
    };
}
