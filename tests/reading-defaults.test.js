import test from 'node:test';
import assert from 'node:assert/strict';
import { openBookLibrary } from '../src/data/book-library.js';
import { mapReadingQueue, ratedBooks, reactionWeight, mapThemeScores } from '../src/data/intellectual-map.js';
import { plannedBooks, readingSnapshot } from '../src/data/map-forecast.js';

const library = openBookLibrary(null);
const book = { title: 'Коллекционер', author: 'Джон Фаулз' };
const shelf = { key: { ...book, status: 'read' } };

test('a shelf-only read counts once at weight one without writing a reaction', () => {
    const entries = [];
    const queue = mapReadingQueue(entries, shelf, library);
    assert.equal(queue[0].reaction, 'read');
    assert.equal(reactionWeight(queue[0]), 1);
    assert.equal(readingSnapshot(queue, [], library.axesFor).projected.length, 1);
    assert.ok(Math.abs(Object.values(mapThemeScores(queue)).reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.deepEqual(entries, []);
    assert.equal(shelf.key.reaction, undefined);
});

test('explicit reactions win, clearing restores the default only while read', () => {
    const entry = { ...book, reaction: '', note: 'note', tags: {}, theme: '' };
    for (const reaction of ['liked', 'changed', 'discussRead', 'discussWant', 'discuss']) {
        const saved = { ...entry, reaction };
        assert.deepEqual(mapReadingQueue([saved], shelf, library), [saved]);
    }
    const queue = mapReadingQueue([entry], shelf, library);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].note, entry.note);
    assert.equal(queue[0].reaction, 'read');
    assert.equal(entry.reaction, '');
    const plans = { key: { ...book, status: 'want' } };
    const moved = mapReadingQueue([entry], plans, library);
    assert.equal(ratedBooks(moved).length, 0);
    assert.equal(plannedBooks(moved, plans, library).length, 1);
    assert.equal(ratedBooks(mapReadingQueue([entry], {}, library)).length, 0);
});
