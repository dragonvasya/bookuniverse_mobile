import test from 'node:test';
import assert from 'node:assert/strict';
import { cooper } from '../src/data/cooper.js';
import { jackman } from '../src/data/jackman.js';
import { keanu } from '../src/data/keanu.js';
import { glukhovsky } from '../src/data/glukhovsky.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { cleanTags } from '../src/data/book-themes.js';
import { mapReadingQueue, reactionWeight } from '../src/data/intellectual-map.js';
import { plannedBooks } from '../src/data/map-forecast.js';
import { layout } from '../src/modules/constellation.js';

const library = openBookLibrary(null);

test('Cooper has ten distinct visible titles and two levels of editorial reaction', () => {
    const { books } = cooper;
    assert.equal(books.length, 10);
    assert.equal(books.reduce((total, book) => total + reactionWeight(book), 0), 29);
    for (const book of books) {
        assert.deepEqual(book.tags, cleanTags(book.tags));
        assert.ok(library.axesFor(book));
    }
    const sky = layout(books, { viewport: 390, rose: true });
    assert.equal(sky.polar.book.title, 'Невыносимая лёгкость бытия');
    assert.equal(new Set(sky.groups.flatMap(group => group.points.map(p => p.key))).size, 10);
});

test('Jackman has nine visible books and four highlighted selections', () => {
    const { books } = jackman;
    assert.equal(books.length, 9);
    assert.deepEqual(books.map(reactionWeight), [5, 5, 2, 5, 2, 5, 2, 2, 2]);
    for (const book of books) {
        assert.deepEqual(library.lookup(book).tags, cleanTags(book.tags));
        assert.ok(library.axesFor(book));
    }
    const sky = layout(books, { viewport: 390, rose: true });
    const visible = new Set(sky.groups.flatMap(group => group.points.map(point => point.key)));
    assert.equal(visible.size, 9);
    assert.deepEqual(visible, new Set(books.map(bookKey)));
});

test('bookmarked featured titles work in forecasts without importing editorial reactions', () => {
    for (const reader of [keanu, glukhovsky, cooper, jackman]) {
        for (const { title, author } of reader.books) {
            const book = { title, author, status: 'want' };
            const [plan] = plannedBooks([], { book }, library);
            assert.ok(plan.theme, title);
            assert.equal(bookKey(plan), bookKey(book));
            assert.equal(library.lookup(book).reaction, undefined);
            const [read] = mapReadingQueue([], { book: { ...book, status: 'read' } }, library);
            assert.equal(read.reaction, 'read');
            assert.equal(read.note, '');
            assert.equal(read.theme, plan.theme);
        }
    }
});
