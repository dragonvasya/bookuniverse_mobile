import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedBooks, readingSnapshot } from '../src/data/map-forecast.js';
import { rankClubProfiles } from '../src/data/club-matching.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { constellationGroups, exampleBooks, mapThemeScores, recommendationPool, nextReads } from '../src/data/intellectual-map.js';

const library = openBookLibrary({ getItem: () => null });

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
    assert.notEqual(middle.description, after.description);
    assert.deepEqual(before, step(0));
});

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
