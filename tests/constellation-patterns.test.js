import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES } from '../src/data/book-themes.js';
import { constellationPattern, figureName } from '../src/data/constellation-patterns.js';

const keys = Array.from({ length: 160 }, (_, i) => 'book-' + i);

test('Metatron has thirteen connected centres and the Flower has nineteen lattice points', () => {
    const cube = constellationPattern('Достижения', keys.slice(0, 13));
    assert.equal(cube.capacity, 13);
    assert.equal(cube.paths.length, 78);
    const flower = constellationPattern('Любовь', keys.slice(0, 19));
    assert.equal(flower.capacity, 19);
    assert.equal(flower.paths.length, 72);
    assert.ok(flower.paths.every(path => path.radius === .5));
});

test('every theme grows from occupied slots only and retains positions as books are appended', () => {
    for (const theme of Object.keys(THEMES)) {
        assert.ok(figureName(theme), theme);
        const full = constellationPattern(theme, keys);
        assert.equal(full.points.size, keys.length);
        const positions = [...full.points.values()];
        assert.equal(new Set(positions.map(p => [p.x.toFixed(6), p.y.toFixed(6)].join())).size, keys.length);
        assert.ok(positions.every(p => Math.hypot(p.x, p.y) <= 1.000001));
        for (const count of [0, 1, 3, full.capacity, full.capacity + 1]) {
            const partial = constellationPattern(theme, keys.slice(0, count));
            const used = [...partial.points.values()];
            assert.deepEqual(used, positions.slice(0, count));
            assert.ok(partial.paths.every(p => used.includes(p.a) && used.includes(p.b)));
            if (count < 2) assert.equal(partial.paths.length, 0);
            if (count >= full.capacity) assert.deepEqual(partial.paths, full.paths);
        }
    }
});

test('the first slot depends on the book and remains stable on redraw', () => {
    const slots = keys.map(key => constellationPattern('Любовь', [key]).points.get(key));
    assert.ok(new Set(slots.map(p => JSON.stringify(p))).size > 10);
    assert.deepEqual(constellationPattern('Любовь', keys), constellationPattern('Любовь', keys));
});
