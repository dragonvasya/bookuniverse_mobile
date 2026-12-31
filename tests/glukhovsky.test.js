import test from 'node:test';
import assert from 'node:assert/strict';
import { glukhovsky } from '../src/data/glukhovsky.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { cleanTags } from '../src/data/book-themes.js';
import { reactionWeight } from '../src/data/intellectual-map.js';
import { layout } from '../src/modules/constellation.js';

test('all nine Glukhovsky selections have catalogue annotations and visible stars', () => {
    const { books } = glukhovsky;
    const library = openBookLibrary(null);
    assert.equal(books.length, 9);
    assert.equal(books.reduce((sum, book) => sum + reactionWeight(book), 0), 27);
    for (const book of books) {
        assert.deepEqual(library.lookup(book).tags, cleanTags(book.tags));
        assert.ok(library.axesFor(book));
    }
    const map = layout(books, { viewport: 390, rose: true });
    // Moral responsibility no longer contributes to leadership.
    assert.equal(map.polar.book.title, 'Благоволительницы');
    const visible = new Set(map.groups.flatMap(group => group.points.map(point => point.key)));
    assert.deepEqual(visible, new Set(books.map(bookKey)));
});
