import { bookKey } from '../data/book-library.js';
import { cleanDraft } from '../data/intellectual-map.js';

const PREFIX = 'bookuniverse_intellectual_map_v1';
export const mapStorageKey = id => id ? PREFIX + ':' + id : PREFIX;

export function loadMap(storage, userId) {
    const raw = JSON.parse(storage.getItem(mapStorageKey(userId)));
    return { draft: cleanDraft(raw), pending: userId ? raw?.pending || {} : {} };
}

// Notes, sharing permissions and personal details stay on the originating device.
function cloudBook({ title, author, reaction, tags, theme }, position) {
    return { title, author, reaction, tags, theme, position };
}

export function queueChanges(pending, before, after, now = Date.now()) {
    const next = { ...pending };
    const old = new Map(before.map(book => [bookKey(book), book]));
    function enqueue(key, book) {
        const last = Date.parse(next[key]?.changed_at) || 0;
        next[key] = { book, changed_at: new Date(Math.max(now, last + 1)).toISOString() };
    }
    after.forEach((book, position) => {
        const key = bookKey(book);
        const value = cloudBook(book, position);
        const previous = old.get(key);
        if (!previous || JSON.stringify(cloudBook(previous, position)) !== JSON.stringify(value)) {
            enqueue(key, value);
        }
        old.delete(key);
    });
    for (const key of old.keys()) enqueue(key, null);
    return next;
}

export function mergeMap(local, pending, sent, remote) {
    const byKey = new Map(local.map(book => [bookKey(book), book]));
    const remaining = { ...pending };
    const order = new Map();
    for (const { book_key: key, book, changed_at } of remote) {
        if (remaining[key]) {
            if (sent[key]?.changed_at !== remaining[key].changed_at ||
                Date.parse(changed_at) < Date.parse(remaining[key].changed_at)) continue;
        }
        if (book === null) {
            byKey.delete(key);
        } else {
            const cleaned = cleanDraft({ books: [book] }).books[0];
            if (!cleaned || bookKey(cleaned) !== key) continue;
            const previous = byKey.get(key);
            byKey.set(key, { ...cleaned, note: previous?.note || '',
                showBook: previous?.showBook === true, showNote: previous?.showNote === true });
            if (Number.isInteger(book.position)) order.set(key, book.position);
        }
        delete remaining[key];
    }
    const books = [...byKey.values()].sort((a, b) =>
        (order.get(bookKey(a)) ?? Infinity) - (order.get(bookKey(b)) ?? Infinity));
    return { books, pending: remaining };
}

// An older browser may still have a guest draft. Never overwrite an existing
// account reaction or copy sharing settings when the owner imports that draft.
export function missingBooks(current, source) {
    const existing = new Set(current.map(bookKey));
    return cleanDraft(source).books.filter(book => !existing.has(bookKey(book)))
        .map(book => ({ ...book, showBook: false, showNote: false }));
}
