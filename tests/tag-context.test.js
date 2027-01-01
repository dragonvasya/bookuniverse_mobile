import test from 'node:test';
import assert from 'node:assert/strict';
import { TAG_TO_THEMES, THEMES, themeEvidence, bookThemeScores } from '../src/data/book-themes.js';
import { beforeContextReview, meanings } from '../src/data/tag-context.js';
import { suggestBookTags } from '../src/data/book-annotation.js';
import { openBookLibrary } from '../src/data/book-library.js';
import { cleanDraft, decodeShelf, encodeShelf, themeGroups, reactionWeight } from '../src/data/intellectual-map.js';
import { plannedBooks } from '../src/data/map-forecast.js';
import { yarovitsyna } from '../src/data/yarovitsyna.js';

test('every specific sense keeps the base coefficient, appears once and resolves to a known theme', () => {
    assert.equal(Object.keys(THEMES).length, 22);
    assert.equal(new Set(meanings.map(([name]) => name)).size, meanings.length);
    for (const [name, theme, tag, original] of meanings) {
        const weight = TAG_TO_THEMES.get(tag)[original];
        assert.deepEqual(suggestBookTags(name), { [name]: 3 }, name);
        assert.deepEqual(themeEvidence({ [name]: 4 }), { [theme]: [4 * weight] }, name);
    }
    for (const [tag, topics] of TAG_TO_THEMES) {
        for (const [name, value] of Object.entries(topics)) {
            assert.ok(THEMES[name] && value > 0 && value <= 1, tag);
        }
        if (tag === 'риск') continue;
        const total = Object.values(bookThemeScores({ [tag]: 5 })).reduce((a, b) => a + b, 0);
        assert.ok(Math.abs(1 - total) < 1e-10, tag);
    }
});

test('ambiguous tags use additional evidence and preserve the scoring formula', () => {
    assert.deepEqual(bookThemeScores({ доверие: 4 }), { Отношения: 1 });
    assert.ok(bookThemeScores({ доверие: 4, товарищество: 5 }).Дружба);
    assert.deepEqual(bookThemeScores({ независимость: 5 }), { Свобода: 1 });
    assert.ok(bookThemeScores({ независимость: 5, призвание: 4 }).Самореализация);
    assert.deepEqual(bookThemeScores({ самоанализ: 4, принятие: 5 }), { Психология: 1 });
    assert.deepEqual(bookThemeScores({ коллектив: 5, труд: 4, конфликт: 3 }), { Общество: 1 });
    assert.deepEqual(bookThemeScores(suggestBookTags('Принятие себя и внутренний конфликт')), { Психология: 1 });
    assert.deepEqual(bookThemeScores(suggestBookTags('Политический конфликт')), { Власть: 1 });
    const scores = bookThemeScores({ 'поиск себя': 5, 'принятие себя': 4, нормы: 5 });
    const psych = 5 * .9 + 4 * .6 / 2;
    assert.equal(scores.Психология, psych / (psych + 5 * .7));
});

test('previous defaults on personal shelves, plans, local storage and links upgrade without changing personal edits', async () => {
    const affected = openBookLibrary().list().filter(beforeContextReview);
    assert.ok(affected.length);
    for (const book of affected) {
        const { title, author, tags } = book;
        const old = { title, author, tags: beforeContextReview(book), reaction: 'liked', note: 'Заметка' };
        const [updated] = cleanDraft({ books: [old] }).books;
        assert.deepEqual(updated.tags, tags, title);
        assert.equal(updated.reaction, old.reaction);
        assert.equal(updated.note, old.note);
        const library = openBookLibrary({ getItem: () => JSON.stringify(old) });
        assert.deepEqual(library.lookup(old).tags, tags, title);
        assert.deepEqual(plannedBooks([], [{ title, author, status: 'want' }], library)[0].tags, tags, title);
        const custom = { ...old.tags, харизма: 1 };
        assert.deepEqual(cleanDraft({ books: [{ ...old, tags: custom }] }).books[0].tags, custom, title);
    }
    const old = affected.map(b => ({ ...b, tags: beforeContextReview(b), reaction: 'read' }));
    const restored = await decodeShelf(await encodeShelf({ books: old }));
    assert.deepEqual(restored.books.map(b => b.tags), affected.map(b => b.tags));
});

test('editorial weights are conserved and workplace settings do not imply self-realisation', () => {
    const books = yarovitsyna.books;
    const groups = themeGroups(books);
    assert.equal(books.reduce((sum, book) => sum + reactionWeight(book), 0), 49);
    assert.ok(Math.abs(groups.reduce((sum, group) => sum + group.score, 0) - 49) < 1e-10);
    for (const title of ['Аэропорт', 'Отель', 'Масло', 'С жизнью наедине', 'Режиссёр сказал: одевайся теплее, тут холодно']) {
        assert.ok(!bookThemeScores(books.find(b => b.title === title).tags).Самореализация, title);
    }
});
