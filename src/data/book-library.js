import { normalizeAuthorName, normalizeTitle } from './reading-rankings.js';
import { BOOK_ANNOTATIONS } from './book-library-seed.js';
import { cleanTags } from './book-themes.js';

const STORAGE_PREFIX = 'bookuniverse_book_annotation_v1:';

export const bookKey = ({ title, author }) => JSON.stringify([normalizeTitle(title), normalizeTitle(normalizeAuthorName(author))]);

const seed = new Map(BOOK_ANNOTATIONS.map(([title, author, tags]) => {
    const book = { title, author, tags };
    return [bookKey(book), book];
}));

export function openBookLibrary(storage) {
    function fromStorage(key) {
        try {
            const item = JSON.parse(storage.getItem(STORAGE_PREFIX + key));
            if (typeof item?.title !== 'string' || typeof item.author !== 'string' || bookKey(item) !== key) return;
            const tags = cleanTags(item.tags);
            if (Object.keys(tags).length) return { title: item.title, author: item.author, tags };
        } catch {}
    }

    return {
        lookup(book) {
            const key = bookKey(book);
            return fromStorage(key) ?? seed.get(key);
        },
        list() {
            const books = new Map(seed);
            try {
                for (let i = 0; i < storage.length; i++) {
                    const entry = storage.key(i);
                    if (!entry?.startsWith(STORAGE_PREFIX)) continue;
                    const key = entry.slice(STORAGE_PREFIX.length);
                    const book = fromStorage(key);
                    if (book) books.set(key, book);
                }
            } catch {}
            return [...books.values()];
        },
        save({ title, author, tags }) {
            const book = { title, author, tags: cleanTags(tags) };
            if (!Object.keys(book.tags).length) return false;
            const key = bookKey(book);
            const existing = fromStorage(key) ?? seed.get(key);
            const fields = Object.entries(book.tags);
            if (existing && Object.keys(existing.tags).length === fields.length &&
                fields.every(([tag, weight]) => existing.tags[tag] === weight)) return true;
            try {
                storage.setItem(STORAGE_PREFIX + key, JSON.stringify(book));
                return true;
            } catch {
                return false;
            }
        },
    };
}
