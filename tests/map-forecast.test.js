import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedBooks } from '../src/data/map-forecast.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { constellationGroups, exampleBooks, mapThemeScores } from '../src/data/intellectual-map.js';

const library = openBookLibrary({ getItem: () => null });

test('projection combines discussion wishes with shelf plans once, without changing reactions', () => {
    const [read, both, shelfOnly, mapOnly, removed] = exampleBooks;
    const books = [read, ...[both, mapOnly, removed].map(b => ({ ...b, reaction: 'discussWant' }))];
    const shelf = [{ ...shelfOnly, status: 'want' }, { ...both, status: 'want' },
        { ...read, status: 'want' }, { ...removed, status: 'read' }];
    const before = JSON.stringify({ books, shelf });
    const plans = plannedBooks(books, shelf, library);
    assert.deepEqual(plans.map(bookKey), [shelfOnly, both, mapOnly].map(bookKey));
    assert.ok(plans.every(b => b.planned && b.theme && b.reaction === 'read'));
    assert.deepEqual(mapThemeScores(books), mapThemeScores([read]));
    assert.equal(JSON.stringify({ books, shelf }), before);
});

test('an unannotated plan is kept for analysis without inventing a theme', () => {
    const [plan] = plannedBooks([], [{ title: 'Unknown', status: 'want' }], library);
    assert.equal(plan.theme, '');
    assert.deepEqual(constellationGroups([plan]), []);
});

test('a forecast can reveal a minor theme while leaving the original map intact', () => {
    const current = Array.from({ length: 30 }, (_, i) => ({
        title: String(i), author: '', theme: 'Любовь', tags: {}, reaction: 'liked',
    }));
    const before = constellationGroups(current);
    const future = { title: 'Future', author: '', theme: 'Наука', tags: {}, reaction: 'read', planned: true };
    assert.equal(constellationGroups([...current, { ...future, planned: false }]).length, 1);
    const groups = constellationGroups([...current, future]);
    assert.equal(groups.length, 2);
    assert.ok(groups[1].books[0].visible);
    assert.deepEqual(constellationGroups(current), before);
});
