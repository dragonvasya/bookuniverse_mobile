import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDraft } from '../src/data/intellectual-map.js';
import { bookKey } from '../src/data/book-library.js';
import { loadMap, mapStorageKey, queueChanges, mergeMap, missingBooks } from '../src/services/map-sync.js';

const [one, two] = cleanDraft({ books: [
    { title: 'Книга 1', author: 'Автор', reaction: 'liked', note: 'Личное', showBook: true, showNote: true },
    { title: 'Книга 2', author: 'Автор', reaction: 'changed' }
] }).books;
const rows = changes => Object.entries(changes).map(([book_key, value]) => ({ book_key, ...value }));

test('an empty device receives all reactions in saved order without publishing notes', () => {
    const original = Array.from({length: 16}, (_, i) => ({...one, title: 'Том ' + i}));
    const sent = queueChanges({}, [], original);
    assert.ok(!JSON.stringify(sent).includes('Личное'));
    const result = mergeMap([], {}, {}, rows(sent).reverse());
    assert.deepEqual(result.books.map(bookKey), original.map(bookKey));
    assert.ok(result.books.every(b => !b.note && !b.showNote && !b.showBook && b.reaction === 'liked'));
    assert.deepEqual(queueChanges({}, result.books, result.books), {});
});

test('offline reaction survives reload, logout and an in-flight change', () => {
    const sent = queueChanges({}, [], [one], 100);
    const newer = { ...one, reaction: 'changed' };
    const pending = queueChanges(sent, [one], [newer], 100);
    const storage = new Map([[mapStorageKey('a'), JSON.stringify({ books: [newer], pending })]]);
    storage.getItem = key => storage.get(key) ?? null;
    assert.equal(loadMap(storage, 'b').draft.books.length, 0);
    assert.equal(loadMap(storage, null).draft.books.length, 0);
    const local = loadMap(storage, 'a');
    const result = mergeMap(local.draft.books, local.pending, sent, rows(sent));
    assert.deepEqual(result.pending, pending);
    assert.deepEqual(result.books, [newer]);
    const ack = mergeMap([newer], pending, pending, rows(pending));
    assert.deepEqual(ack.pending, {});
    assert.equal(ack.books[0].note, one.note);
});

test('a partial or empty fetch never clears unsent books, only explicit removals do', () => {
    const removed = queueChanges({}, [one, two], [two]);
    assert.equal(removed[bookKey(one)].book, null);
    assert.deepEqual(mergeMap([one, two], {}, {}, []).books, [one, two]);
    assert.deepEqual(mergeMap([one, two], {}, {}, rows(removed)).books, [two]);
    assert.deepEqual(mergeMap([two], removed, removed, []).pending, removed);
});

test('backup import is additive and does not confer sharing permissions', () => {
    const added = missingBooks([two], {books: [one, one, {...two, reaction: 'read'}]});
    assert.deepEqual(added, [{ ...one, showBook: false, showNote: false }]);
    assert.deepEqual(missingBooks([one, two], {books: [one]}), []);
});

test('a newer server reaction wins over an older edit, private note stays local', () => {
    const sent = queueChanges({}, [], [one], 100);
    const newer = queueChanges({}, [], [{...one, reaction: 'changed'}], 101);
    const result = mergeMap([one], sent, sent, rows(newer));
    assert.equal(result.books[0].reaction, 'changed');
    assert.equal(result.books[0].note, 'Личное');
    assert.deepEqual(result.pending, {});
});
