import test from 'node:test';
import assert from 'node:assert/strict';
import { vodianova } from '../src/data/vodianova.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { reactionWeight, themeGroups } from '../src/data/intellectual-map.js';
import { layout } from '../src/modules/constellation.js';

test('each Vodianova story has a visible star and stays off personal shelves', () => {
    const { books } = vodianova;
    const library = openBookLibrary(null);
    const keys = new Set(books.map(bookKey));
    assert.equal(keys.size, 11);
    for (const book of books) {
        assert.ok(book.story && !/балл|https?:/i.test(book.story));
        const shared = library.lookup(book);
        assert.deepEqual(shared.tags, book.tags);
        assert.ok(library.axesFor(book));
        assert.equal(shared.story, undefined);
        assert.equal(reactionWeight(shared), 0);
    }
    for (const viewport of [320, 390, 768]) {
        const sky = layout(books, { viewport, rose: true });
        assert.deepEqual(new Set(sky.groups.flatMap(g => g.points.map(p => p.key))), keys);
    }
});

test('all eleven scores are distributed across themes without double counting', () => {
    const { books } = vodianova;
    assert.deepEqual(books.map(reactionWeight), [10, 10, 10, 10, 9, 8, 4, 4, 4, 4, 4]);
    const total = themeGroups(books).reduce((sum, group) => sum + group.score, 0);
    assert.ok(Math.abs(total - 77) < 1e-9);
});
