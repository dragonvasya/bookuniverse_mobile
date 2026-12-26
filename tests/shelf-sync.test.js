import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planShelfChanges, queueBook, reconcileShelf } from '../src/services/shelf-sync.js';

const early = '2026-12-10T13:00:00.000Z';
const late = '2026-12-11T13:00:00.000Z';
const want = { title: 'A', status: 'want', dateAdded: early };
const read = { title: 'A', status: 'read', dateAdded: late };
const shelf = books => ({ books, pendingBooks: {} });

test('an unmodified device accepts changes and deletions without uploading stale copies', () => {
    const local = shelf({ a: want, removed: want });
    const remote = { a: read };
    assert.deepEqual(planShelfChanges(local, remote), { save: {}, remove: [] });
    assert.deepEqual(reconcileShelf(local, local, remote), shelf({ a: read }));
});

test('changes and deletions made offline survive reload, then propagate to a second device', () => {
    const cloud = { a: want, b: want };
    const mobile = shelf({ ...cloud });
    const laptop = shelf({ ...cloud });
    queueBook(mobile, 'a', read, late);
    queueBook(mobile, 'b', null, late);
    const restored = JSON.parse(JSON.stringify(mobile));
    const changes = planShelfChanges(restored, cloud);
    assert.deepEqual(changes, { save: { a: read }, remove: [{ key: 'b', at: late }] });
    Object.assign(cloud, changes.save);
    for (const row of changes.remove) delete cloud[row.key];
    assert.deepEqual(reconcileShelf(restored, restored, cloud), shelf({ a: read }));
    assert.deepEqual(reconcileShelf(laptop, laptop, cloud), shelf({ a: read }));
});

test('newer remote status wins over an older offline mark or deletion', () => {
    const local = shelf({});
    queueBook(local, 'a', want, early);
    queueBook(local, 'b', null, early);
    const cloud = { a: read, b: read };
    assert.deepEqual(planShelfChanges(local, cloud), { save: {}, remove: [] });
    assert.deepEqual(reconcileShelf(local, local, cloud), shelf(cloud));
});

test('a second tap during a slow request remains pending', () => {
    const local = shelf({});
    queueBook(local, 'a', want, early);
    const sent = structuredClone(local);
    queueBook(local, 'a', read, late);
    queueBook(local, 'b', null, late);
    const received = { a: want, b: want };
    const merged = reconcileShelf(local, sent, received);
    assert.deepEqual(merged, { books: { a: read }, pendingBooks: { a: late, b: late } });
    assert.deepEqual(planShelfChanges(merged, received), { save: { a: read }, remove: [{ key: 'b', at: late }] });
});

test('no upload plan can be made from a failed shelf read', () => {
    const local = shelf({});
    queueBook(local, 'a', read, late);
    assert.throws(() => planShelfChanges(local, null));
    assert.equal(local.pendingBooks.a, late);
});
