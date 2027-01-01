import test from 'node:test';
import assert from 'node:assert/strict';
import { originalCatalogueTags, priorCatalogueTags } from '../src/data/catalogue-revisions.js';
import { cleanTags, bookThemeScores } from '../src/data/book-themes.js';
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
for (const reader of [...professionals.map(p => p.shelf), lebedev, keanu, cooper, glukhovsky, jackman, vodianova, yarovitsyna]) {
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
    for (const name of ['Технологии', 'Бизнес', 'Образование']) {
        const row = match.themes.find(row => row.name === name);
        assert.ok(row.mine > 0 && row.mine === row.theirs);
    }
});

test('legacy defaults update on drafts, stored annotations, plans and public links without replacing custom tags', async () => {
    const old = { title: 'Introduction to Linear Algebra', author: 'Гилберт Стрэнг',
        tags: { мастерство: 3, 'научный метод': 4, рациональность: 5 },
        theme: 'Наука', reaction: 'liked', note: 'my note', showBook: true };
    const { books } = cleanDraft({ books: [old] });
    assert.equal(books[0].theme, 'Технологии');
    assert.equal(books[0].reaction, old.reaction);
    assert.equal(books[0].note, old.note);
    assert.equal(books[0].showBook, true);
    const decoded = await decodeShelf(await encodeShelf({ books: [old] }));
    assert.deepEqual(themeGroups(decoded.books).map(group => group.name), ['Технологии']);
    const storage = { getItem: () => JSON.stringify(old) };
    const plans = plannedBooks([], [{ ...old, status: 'want' }], openBookLibrary(storage));
    assert.equal(plans[0].theme, 'Технологии');
    const custom = { ...old, tags: { ...old.tags, мастерство: 5 } };
    assert.deepEqual(cleanDraft({ books: [custom] }).books[0].tags, custom.tags);
    assert.deepEqual(cleanDraft({ books: [{ ...old, author: 'Другой автор' }] }).books[0].tags, old.tags);
});

test('catalogue audit preserves reactions, personal edits, forecasts and saved public links', async () => {
    const books = library.list();
    const old = [];
    for (const book of books) {
        const { title, author, tags } = book;
        assert.deepEqual(cleanTags(tags), tags, title);
        const sum = Object.values(bookThemeScores(tags)).reduce((a, b) => a + b, 0);
        assert.ok(Math.abs(sum - 1) < 1e-10, title);
        const previous = originalCatalogueTags(book);
        if (!previous) continue;
        const entry = { title, author, tags: previous, reaction: 'changed', note: 'Моя заметка' };
        old.push(entry);
        const [updated] = cleanDraft({ books: [entry] }).books;
        assert.deepEqual(updated.tags, tags, title);
        assert.equal(updated.reaction, entry.reaction);
        assert.equal(updated.note, entry.note);
        const stored = openBookLibrary({ getItem: () => JSON.stringify(entry) });
        assert.deepEqual(stored.lookup(entry).tags, tags, title);
        const [planned] = plannedBooks([], [{ title, author, status: 'want' }], stored);
        assert.deepEqual(planned.tags, tags, title);
        const manual = { ...previous, харизма: 1, прощение: 1 };
        const [custom] = cleanDraft({ books: [{ ...entry, tags: manual }] }).books;
        assert.deepEqual(custom.tags, manual, title);
    }
    assert.ok(old.length > 0);
    for (let i = 0; i < old.length; i += 12) {
        const batch = old.slice(i, i + 12);
        const link = await decodeShelf(await encodeShelf({ books: batch }));
        assert.deepEqual(link.books.map(b => b.tags), batch.map(b => library.lookup(b).tags));
    }
});

test('updated author credits retain the previous personal book identity', () => {
    for (const [title, author, expected] of [
        ['Выбор сильнейших', 'Эгон Зендер', 'Клаудио Фернандес-Араос'],
        ['Путешествие сознания', 'Шри Ауробиндо', 'Сатпрем'],
        ['Из ничего', 'Эрик Рубин', 'Рик Рубин'],
    ]) {
        const book = library.lookup({ title, author });
        assert.equal(book.author, expected);
        const tags = originalCatalogueTags(book) ?? book.tags;
        assert.deepEqual(cleanDraft({ books: [{ title, author, tags }] }).books[0].tags, book.tags);
        assert.equal(library.lookup({ title, author: 'Другой автор' }), undefined);
    }
});

test('creative context updates the previous defaults on personal maps without changing reader weights', async () => {
    for (const book of library.list().filter(priorCatalogueTags)) {
        const tags = priorCatalogueTags(book);
        const saved = { title: book.title, author: book.author, tags, reaction: 'liked', note: 'Моя заметка' };
        const [updated] = cleanDraft({ books: [saved] }).books;
        assert.deepEqual(updated.tags, book.tags);
        assert.equal(updated.note, saved.note);
        assert.equal(updated.reaction, saved.reaction);
        assert.deepEqual(openBookLibrary({ getItem: () => JSON.stringify(saved) }).lookup(book).tags, book.tags);
        const manual = { ...tags, любовь: 2 };
        assert.deepEqual(cleanDraft({ books: [{ ...saved, tags: manual }] }).books[0].tags, manual);
        const link = await decodeShelf(await encodeShelf({ books: [saved] }));
        assert.deepEqual(link.books[0].tags, book.tags);
    }
    const titles = yarovitsyna.books.filter(b => bookThemeScores(b.tags).Творчество).map(b => b.title);
    assert.deepEqual(titles, ['Мастер и Маргарита', 'История на миллион долларов',
        'Школа литературного и сценарного мастерства', 'Картье']);
    assert.equal(yarovitsyna.books.reduce((sum,b) => sum + b.editorialScore, 0), 49);
});
