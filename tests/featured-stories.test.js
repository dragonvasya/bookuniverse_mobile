import test from 'node:test';
import assert from 'node:assert/strict';
import { keanu } from '../src/data/keanu.js';
import { lebedev } from '../src/data/lebedev.js';
import { glukhovsky } from '../src/data/glukhovsky.js';
import { cooper } from '../src/data/cooper.js';
import { jackman } from '../src/data/jackman.js';
import { vodianova } from '../src/data/vodianova.js';
import { yarovitsyna } from '../src/data/yarovitsyna.js';
import { bookKey } from '../src/data/book-library.js';
import { reactionWeight } from '../src/data/intellectual-map.js';
import { layout } from '../src/modules/constellation.js';

for (const [reader, count, total] of [
    [lebedev, 37, 101], [yarovitsyna, 17, 49],
    [keanu, 16, 47], [glukhovsky, 9, 27], [cooper, 10, 29], [jackman, 9, 30], [vodianova, 11, 77],
]) {
    test(reader.person.name + ' has a reachable story for every book and the expected total', () => {
        const keys = new Set(reader.books.map(bookKey));
        assert.equal(keys.size, count);
        assert.equal(reader.books.reduce((sum, book) => sum + reactionWeight(book), 0), total);
        for (const book of reader.books) {
            assert.ok(book.story?.trim(), book.title);
            assert.doesNotMatch(book.story, /балл|https?:|AMA,|ELLE,/i);
        }
        for (const viewport of [320, 390, 768]) {
            const sky = layout(reader.books, { viewport, rose: true });
            assert.deepEqual(new Set(sky.groups.flatMap(group => group.points.map(point => point.key))), keys);
        }
    });
}

test('Yarovitsyna distinguishes annual rereading and strong personal responses', () => {
    const scores = new Map(yarovitsyna.books.map(book => [book.title, reactionWeight(book)]));
    assert.equal(yarovitsyna.scoring.maximum, 5);
    assert.equal(scores.get('Мастер и Маргарита'), 5);
    assert.equal(scores.get('С жизнью наедине'), 4);
    assert.equal(scores.get('Крутой маршрут'), 4);
    assert.equal(scores.get('Вы хотите поговорить об этом?'), 4);
    assert.equal(scores.get('Аэропорт'), 3);
    assert.equal(scores.get('Отель'), 3);
    assert.equal(scores.get('Школа литературного и сценарного мастерства'), 2);
});
