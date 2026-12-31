import test from 'node:test';
import assert from 'node:assert/strict';
import { professionals } from '../src/data/professionals.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { cleanTags } from '../src/data/book-themes.js';
import { reactionWeight } from '../src/data/intellectual-map.js';
import { layout } from '../src/modules/constellation.js';

const { shelf } = professionals[0];
test('professional profile uses only a role and a neutral reading list', () => {
    assert.deepEqual(shelf.person, { name: 'Вице-президент Сбера' });
    const library = openBookLibrary();
    for (const book of shelf.books) {
        assert.equal(reactionWeight(book), 1);
        assert.deepEqual(cleanTags(book.tags), book.tags);
        assert.ok(book.story.startsWith(book.year));
        assert.ok(library.axesFor(book));
        assert.deepEqual(library.lookup(book).tags, book.tags, book.title);
    }
});
for (const [year, count] of [['', 78], ['2025', 41], ['2024', 14], ['2023', 23]]) {
    test('all entries have mobile stars for ' + (year || 'all years'), () => {
        const books = shelf.books.filter(book => !year || book.year === year);
        const keys = new Set(books.map(bookKey));
        assert.equal(keys.size, count);
        for (const viewport of [320, 390, 768]) {
            const sky = layout(books, { viewport, rose: true });
            assert.deepEqual(new Set(sky.groups.flatMap(group => group.points.map(point => point.key))), keys);
        }
    });
}
