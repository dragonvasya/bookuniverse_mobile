import test from 'node:test';
import assert from 'node:assert/strict';
import { keanu } from '../src/data/keanu.js';
import { compareMaps } from '../src/data/map-comparison.js';
import { layout } from '../src/modules/constellation.js';

test('editorial shelf is read-only and comparison includes small themes', () => {
    const original = JSON.stringify(keanu);
    assert.equal(keanu.books.length, 16);
    assert.equal(compareMaps([], keanu.books), null);
    const same = compareMaps(keanu.books, keanu.books);
    assert.ok(Math.abs(1 - same.overlap) < 1e-10);
    assert.ok(same.themes.some(row => row.mine < .05));
    const subset = keanu.books.slice(0, 5);
    const result = compareMaps(subset, keanu.books);
    assert.equal(result.common.length, 5);
    assert.equal(result.overlap.toFixed(3), '0.813');
    assert.equal(JSON.stringify(keanu), original);
});

test('wind rose keeps bearings during forecasts and projects paths onto the same vertices as stars', () => {
    for (const viewport of [320, 390, 768]) {
        const options = { viewport, anchors: new Map(), rose: true };
        const before = layout(keanu.books.slice(0, 5), options);
        const after = layout(keanu.books, options);
        assert.equal(after.polar.book.title, 'Три стигмата Палмера Элдрича');
        assert.equal(new Set(after.groups.map(g => g.wind)).size, after.groups.length);
        for (const g of after.groups) {
            const prev = before.groups.find(h => h.name === g.name);
            if (prev) assert.equal(prev.wind, g.wind);
            assert.ok(g.scale <= after.groups[0].scale && g.z >= after.groups[0].z);
            for (const p of g.points) assert.ok(p.x > 0 && p.x < 1000 && p.y > 0 && p.y < 1000);
            for (const line of g.lines) for (const end of [line[0], line.at(-1)]) {
                assert.ok(g.points.some(p => Math.hypot(p.x-g.cx-end.x, p.y-g.cy-end.y)<1e-5));
            }
        }
    }
});
