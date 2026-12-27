import test from 'node:test';
import assert from 'node:assert/strict';
import { mapVisibility } from '../src/modules/map-visibility.js';
import { mapReadingQueue, exampleBooks } from '../src/data/intellectual-map.js';

test('hiding and restoring a book preserves its reaction, order and account boundaries', () => {
    const data = new Map();
    const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    const first = { ...exampleBooks[0] };
    const sameTitle = { ...first, author: 'Другой автор' };
    const books = [first, sameTitle, exampleBooks[1]];
    const before = JSON.stringify(books);
    mapVisibility(storage, 'reader').toggle(first);
    const reopened = mapVisibility(storage, 'reader');
    assert.deepEqual(reopened.visible(books), [sameTitle, books[2]]);
    for (const owner of [null, 'another']) assert.deepEqual(mapVisibility(storage, owner).visible(books), books);
    reopened.toggle({ ...first });
    assert.deepEqual(reopened.visible(books), books);
    assert.equal(JSON.stringify(books), before);
});

test('automatic read status does not bring a hidden book back onto the map', () => {
    let saved;
    const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
    const book = { ...exampleBooks[0], status: 'read', reaction: '' };
    const queue = () => mapReadingQueue([], { book }, { lookup: () => book });
    mapVisibility(storage).toggle(book);
    const visibility = mapVisibility(storage);
    assert.deepEqual(visibility.visible(queue()), []);
    visibility.toggle(book);
    assert.equal(visibility.visible(queue())[0].reaction, 'read');
    assert.equal(book.reaction, '');
});
