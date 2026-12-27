import { bookKey } from '../data/book-library.js';

// Keep the visibility preference separate from shelf status and map reactions.
export function mapVisibility(storage, owner) {
    const key = 'bookuniverse_hidden_map_books_v1:' + (owner || 'guest');
    function read() {
        const keys = JSON.parse(storage.getItem(key) ?? '[]');
        if (!Array.isArray(keys)) throw new Error('Invalid map visibility');
        return new Set(keys);
    }
    let hidden;
    try { hidden = read(); } catch { hidden = new Set(); }
    return {
        visible: books => books.filter(book => !hidden.has(bookKey(book))),
        isHidden: book => hidden.has(bookKey(book)),
        toggle(book) {
            const next = read();
            const id = bookKey(book);
            if (!next.delete(id)) next.add(id);
            storage.setItem(key, JSON.stringify([...next]));
            hidden = next;
        },
    };
}

export function eyeButton(hidden, index) {
    const label = hidden ? 'показать книгу на карте' : 'скрыть книгу из карты';
    return `<button type="button" class="map-eye" data-eye="${index}" title="${label}" aria-label="${label}" aria-pressed="${hidden}">
        <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            ${hidden ? '<path d="M3 3l18 18M9 5.5A10 10 0 0 1 12 5c6.5 0 10 7 10 7s-1 2-3 3.9M15.5 18.4A10 10 0 0 1 12 19C5.5 19 2 12 2 12s1.2-2.5 4-4.8M9.9 9.9a3 3 0 0 0 4.2 4.2"/>' : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'}
        </svg></button>`;
}
