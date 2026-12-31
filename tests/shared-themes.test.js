import test from 'node:test';
import assert from 'node:assert/strict';
import { openBookLibrary } from '../src/data/book-library.js';
import { compareMaps } from '../src/data/map-comparison.js';
import { cleanDraft, decodeShelf, encodeShelf, mapReadingQueue, themeGroups } from '../src/data/intellectual-map.js';
import { plannedBooks } from '../src/data/map-forecast.js';
import { professionals } from '../src/data/professionals.js';
import { keanu } from '../src/data/keanu.js';
import { lebedev } from '../src/data/lebedev.js';
import { cooper } from '../src/data/cooper.js';
import { glukhovsky } from '../src/data/glukhovsky.js';
import { jackman } from '../src/data/jackman.js';
import { vodianova } from '../src/data/vodianova.js';
import { yarovitsyna } from '../src/data/yarovitsyna.js';

const library = openBookLibrary();
const profile = professionals[0].shelf;
for (const reader of [profile, lebedev, keanu, cooper, glukhovsky, jackman, vodianova, yarovitsyna]) {
    test(reader.person.name + ' uses the same theme distribution per book as personal shelves', () => {
        for (const book of reader.books) {
            const { title, author } = book;
            const personal = mapReadingQueue([], [{ title, author, status: 'read' }], library);
            const comparison = compareMaps(personal, [book]);
            assert.ok(Math.abs(comparison.overlap - 1) < 1e-10, title);
            assert.equal(comparison.common.length, 1);
        }
    });
}

test('equal weights on the same 78 titles give full overlap', () => {
    const items = profile.books.map(({ title, author }) => ({ title, author, status: 'read' }));
    const personal = mapReadingQueue([], items, library);
    const match = compareMaps(personal, profile.books);
    assert.equal(match.common.length, 78);
    assert.ok(Math.abs(match.overlap - 1) < 1e-10);
    for (const name of ['ИИ и технологии', 'Бизнес и экономика', 'Образование']) {
        const row = match.themes.find(row => row.name === name);
        assert.ok(row.mine > 0 && row.mine === row.theirs);
    }
});

test('legacy defaults update on drafts, stored annotations, plans and public links without replacing custom tags', async () => {
    const old = { title: 'Introduction to Linear Algebra', author: 'Гилберт Стрэнг',
        tags: { мастерство: 3, 'научный метод': 4, рациональность: 5 },
        theme: 'Наука', reaction: 'liked', note: 'my note', showBook: true };
    const { books } = cleanDraft({ books: [old] });
    assert.equal(books[0].theme, 'ИИ и технологии');
    assert.equal(books[0].reaction, old.reaction);
    assert.equal(books[0].note, old.note);
    assert.equal(books[0].showBook, true);
    const decoded = await decodeShelf(await encodeShelf({ books: [old] }));
    assert.deepEqual(themeGroups(decoded.books).map(group => group.name), ['ИИ и технологии']);
    const storage = { getItem: () => JSON.stringify(old) };
    const plans = plannedBooks([], [{ ...old, status: 'want' }], openBookLibrary(storage));
    assert.equal(plans[0].theme, 'ИИ и технологии');
    const custom = { ...old, tags: { ...old.tags, мастерство: 5 } };
    assert.deepEqual(cleanDraft({ books: [custom] }).books[0].tags, custom.tags);
    assert.deepEqual(cleanDraft({ books: [{ ...old, author: 'Другой автор' }] }).books[0].tags, old.tags);
});
