import test from 'node:test';
import assert from 'node:assert/strict';
import { professionals } from '../src/data/professionals.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { cleanTags } from '../src/data/book-themes.js';
import { reactionWeight, themeGroups } from '../src/data/intellectual-map.js';
import { suggestBookTags } from '../src/data/book-annotation.js';
import { layout } from '../src/modules/constellation.js';

const { shelf } = professionals[0];
test('technical reading shares a theme without inflating science or self-realization', () => {
    const groups = themeGroups(shelf.books);
    const titles = name => groups.find(group => group.name === name).books.map(entry => entry.book.title);
    assert.deepEqual(titles('Наука').sort(), [
        'Краткая история почти всего на свете', 'Политика у шимпанзе. Власть и секс у приматов',
    ]);
    const tech = titles('ИИ и технологии');
    for (const title of ['The C Programming Language', 'Introduction to Linear Algebra',
        'Algorithms Illuminated. Part 1: The Basics', 'ROS Core in 5 Days', 'AI Engineering']) {
        assert.ok(tech.includes(title));
        assert.ok(!titles('Самореализация').includes(title));
    }
    assert.ok(titles('Бизнес и экономика').includes('Четыре шага к озарению'));
    assert.ok(titles('Образование').includes('Active Learning Online'));
});

test('technical descriptions suggest computing tags, without confusing AI with art', () => {
    const tags = suggestBookTags('Искусственный интеллект, алгоритмы и линейная алгебра');
    assert.ok(tags.ии && tags.алгоритмы && tags['математика вычислений']);
    assert.ok(!tags.искусство);
});

test('professional profile uses only a role and a neutral reading list', () => {
    assert.deepEqual(shelf.person, { name: 'Вице-президент Сбера' });
    const library = openBookLibrary();
    for (const book of shelf.books) {
        assert.equal(reactionWeight(book), 1);
        assert.deepEqual(cleanTags(book.tags), book.tags);
        assert.ok(book.story.startsWith(book.year));
        assert.ok(library.axesFor(book));
        assert.deepEqual(library.lookup(book).tags, book.tags, book.title);
    }
});
for (const [year, count] of [['', 78], ['2025', 41], ['2024', 14], ['2023', 23]]) {
    test('all entries have mobile stars for ' + (year || 'all years'), () => {
        const books = shelf.books.filter(book => !year || book.year === year);
        const keys = new Set(books.map(bookKey));
        assert.equal(keys.size, count);
        for (const viewport of [320, 390, 768]) {
            const sky = layout(books, { viewport, rose: true });
            assert.deepEqual(new Set(sky.groups.flatMap(group => group.points.map(point => point.key))), keys);
        }
    });
}

test('Dashkiev has one entry per material, with shared tags and no personal ratings', () => {
    const { shelf } = professionals.find(reader => reader.hash === '#shelf=dashkiev');
    const library = openBookLibrary();
    assert.equal(shelf.person.name, 'Михаил Дашкиев');
    assert.equal(shelf.books.length, 126);
    assert.equal(shelf.books.filter(book => book.title === 'Жизнь 3.0').length, 1);
    for (const book of shelf.books) {
        assert.ok(book.story && book.contextLabel);
        assert.equal(reactionWeight(book), 1);
        assert.deepEqual(cleanTags(book.tags), book.tags, book.title);
        assert.deepEqual(library.lookup(book).tags, book.tags, book.title);
        assert.ok(library.axesFor(book), book.title);
    }
    const keys = new Set(shelf.books.map(bookKey));
    assert.equal(keys.size, 126);
    for (const viewport of [320, 390, 768]) {
        const sky = layout(shelf.books, { viewport, rose: true });
        assert.deepEqual(new Set(sky.groups.flatMap(group => group.points.map(point => point.key))), keys);
    }
});
