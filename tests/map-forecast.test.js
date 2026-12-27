import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedBooks, readingSnapshot, reorderForecast } from '../src/data/map-forecast.js';
import { rankClubProfiles } from '../src/data/club-matching.js';
import { readingQueue, sameOrder, moveReadingItem } from '../src/data/reading-order.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { REVIEWED_BOOK_ANNOTATIONS } from '../src/data/book-library-seed.js';
import { cleanTags } from '../src/data/book-themes.js';
import { constellationGroups, exampleBooks, mapThemeScores, recommendationPool, nextReads } from '../src/data/intellectual-map.js';

const library = openBookLibrary({ getItem: () => null });

test('reviewed catalogue entries work offline on both shelves without a manual theme', () => {
    for (const { title, author, tags } of REVIEWED_BOOK_ANNOTATIONS) {
        const item = { title, author };
        assert.deepEqual(cleanTags(tags), tags, title);
        assert.deepEqual(library.lookup(item).tags, tags, title);
        assert.ok(library.axesFor(item), title);
        const [plan] = plannedBooks([], [{ ...item, status: 'want' }], library);
        assert.ok(plan.theme, title);
        assert.ok(constellationGroups([plan]).some(group => group.books.some(b => b.visible)), title);
    }
});

test('reordering keeps the step, updates the selected prefix and retains book annotations', () => {
    const plans = exampleBooks.slice(0, 4).map(b => ({ ...b, planned: true, reaction: 'read' }));
    const original = plans.slice();
    const step = 2;
    const axes = book => Array(5).fill(original.indexOf(book));
    const preview = () => readingSnapshot([], plans.slice(0, step), axes);
    const before = preview();
    const next = [original[0], original[3], original[2], original[1]].map(book => ({ ...book }));
    assert.equal(reorderForecast(plans, next), true);
    const after = preview();
    assert.equal(after.projected.length, step);
    assert.equal(after.stepBook, original[3]);
    assert.notDeepEqual(after.motivations, before.motivations);
    assert.notDeepEqual(after.taste.axes, before.taste.axes);
    assert.equal(reorderForecast(plans, original), true);
    assert.deepEqual(preview(), before);
    assert.equal(reorderForecast(plans, original.slice(1)), false);
    assert.equal(reorderForecast(plans, [...original.slice(1), exampleBooks[5]]), false);
    assert.deepEqual(plans, original);
});

test('next reads exclude the full queue even at zero, follow the current step and reset', () => {
    const science = { 'научный метод': 5 }, love = { 'романтические отношения': 5 };
    const book = (title, tags) => ({ title, tags, author: 'Author' });
    const current = [{ ...book('current', science), theme: 'Наука', reaction: 'changed' }];
    const plans = [book('first', love), book('second', science)].map((b, i) =>
        ({ ...b, theme: i ? 'Наука' : 'Любовь', reaction: 'read', planned: true }));
    const pool = recommendationPool([...plans, ...current, book('A', science), book('B', science),
        book('C', science), book('D', love)], [...current, ...plans]);
    const step = n => nextReads(current.concat(plans.slice(0, n)), pool);
    const titles = n => step(n).map(b => b.title);
    assert.deepEqual(titles(0), ['A', 'B', 'C']);
    assert.deepEqual(titles(1), ['A', 'B', 'D']);
    assert.equal(step(1)[2].follows, 'first');
    assert.deepEqual(titles(2), ['A', 'B', 'C']);
    assert.deepEqual(titles(0), ['A', 'B', 'C']);
});

test('moving the slider recalculates the profile, motives and ranked clubs and is reversible', () => {
    const read = { title: 'A', theme: 'Наука', reaction: 'read', tags: {} };
    const plans = ['B', 'C'].map(title => ({ title, theme: 'Любовь', reaction: 'read', tags: {}, planned: true }));
    const axesFor = book => Array(5).fill(book === read ? -3 : 3);
    const clubs = [{ id: 'a' }, { id: 'b' }];
    const profiles = new Map(clubs.map((club, i) => {
        const style = { axes: axesFor(i ? plans[0] : read), count: 2 };
        return [club.id, { historical: style, current: style }];
    }));
    const step = n => {
        const snapshot = readingSnapshot([read], plans.slice(0, n), axesFor);
        const matches = rankClubProfiles(clubs, snapshot.taste, profiles);
        return { ...snapshot, matches };
    };
    const before = step(0), middle = step(1), after = step(2);
    assert.equal(before.matches[0].club.id, 'a');
    assert.equal(after.matches[0].club.id, 'b');
    assert.deepEqual([before, middle, after].map(s => s.matches[0].fit), [100, 70, 80]);
    assert.notEqual(before.motivations[0][0], after.motivations[0][0]);
    assert.notEqual(before.description, middle.description);
    assert.equal(middle.stepBook.title, 'B');
    assert.equal(after.stepBook.title, 'C');
    assert.deepEqual(before, step(0));
});

test('only profile plans appear, in shelf order, ignoring stale map wishes and dates', () => {
    const [read, both, shelfOnly, mapOnly, removed] = exampleBooks;
    const books = [read, ...[both, mapOnly, removed].map(b => ({ ...b, reaction: 'discussWant' }))];
    const shelf = [{ ...shelfOnly, status: 'want', dateAdded: '2026-12-27' }, { ...both, status: 'want', dateAdded: '2026-12-01' },
        { ...read, status: 'want' }, { ...removed, status: 'read' }];
    const before = JSON.stringify({ books, shelf });
    const plans = plannedBooks(books, shelf, library);
    assert.deepEqual(plans.map(bookKey), [shelfOnly, both].map(bookKey));
    assert.deepEqual(plannedBooks(books, {}, library), []);
    const snapshot = readingSnapshot(books, plans, library.axesFor);
    assert.equal(snapshot.stepBook.title, both.title);
    assert.ok(plans.every(b => b.planned && b.theme && b.reaction === 'read'));
    assert.deepEqual(mapThemeScores(books), mapThemeScores([read]));
    assert.equal(JSON.stringify({ books, shelf }), before);
});

test('an unannotated plan is kept for analysis without inventing a theme', () => {
    const [plan] = plannedBooks([], [{ title: 'Unknown', status: 'want' }], library);
    assert.equal(plan.theme, '');
    assert.deepEqual(constellationGroups([plan]), []);
    const snapshot = readingSnapshot([], [...exampleBooks, plan], library.axesFor);
    assert.equal(snapshot.stepBook.title, 'Unknown');
});

test('saved shelf order drives every slider step and survives refreshed shelf membership', () => {
    const shelf = Object.fromEntries(exampleBooks.map((b, i) => [String(i), { ...b, status: 'want' }]));
    const before = JSON.stringify(shelf);
    const queue = readingQueue(shelf);
    moveReadingItem(queue, 8, 0);
    moveReadingItem(queue, 2, 3);
    const order = queue.map(([key]) => key);
    assert.ok(sameOrder(order, JSON.parse(JSON.stringify(order))));
    const plans = plannedBooks([], shelf, library, order);
    for (const [index, key] of order.entries()) {
        const snapshot = readingSnapshot([], plans.slice(0, index + 1), library.axesFor);
        assert.equal(snapshot.stepBook.title, shelf[key].title);
    }
    assert.equal(JSON.stringify(shelf), before);
    shelf['0'].status = 'read';
    delete shelf['1'];
    shelf.new = { title: 'Next', status: 'want' };
    assert.deepEqual(readingQueue(shelf, order).map(([key]) => key), ['8','2','3','4','5','6','7','new']);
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
