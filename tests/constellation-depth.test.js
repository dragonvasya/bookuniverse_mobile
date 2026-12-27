import test from 'node:test';
import assert from 'node:assert/strict';
import { layout } from '../src/modules/constellation.js';
import { THEMES, exampleBooks, constellationGroups } from '../src/data/intellectual-map.js';

test('smaller shares project farther away, with the same books and a shorter sky', () => {
    const original = constellationGroups(exampleBooks);
    for (const viewport of [285, 325, 390, 610, 1000]) {
        const { groups, height } = layout(exampleBooks, { viewport });
        assert.ok(height < Math.ceil(groups.length / 2) * 360);
        assert.deepEqual(groups.map(g => g.name), original.map(g => g.name));
        groups.forEach((group, index) => {
            const nearer = groups[index - 1];
            if (nearer && nearer.share > group.share) {
                assert.ok(nearer.z < group.z);
                assert.ok(nearer.scale > group.scale);
            }
            assert.deepEqual(group.points.map(p => p.key).sort(),
                original[index].books.filter(b => b.visible).map(b => b.key).sort());
        });
    }
});

test('dense projections keep labels separate and stars connected to their paths', () => {
    const themes = Object.keys(THEMES);
    const books = Array.from({ length: themes.length * 15 }, (_, i) =>
        ({ title: String(i), theme: themes[i % themes.length], tags: {}, reaction: 'read' }));
    for (const viewport of [280, 375, 620, 1000]) {
        const { groups, height } = layout(books, { viewport });
        assert.equal(groups.length, themes.length);
        for (const g of groups) {
            assert.ok(g.labelY + g.gap <= height);
            for (const other of groups) {
                if (other === g) continue;
                assert.ok(Math.abs(g.labelY - other.labelY) >= g.gap + other.gap ||
                    Math.abs(g.cx - other.cx) >= (g.labelWidth + other.labelWidth) / 2);
            }
            for (const p of g.points) {
                assert.ok(p.x > 0 && p.x < 1000 && p.y > 0 && p.y < g.labelY);
            }
            for (const line of g.lines) {
                for (const end of [line[0], line.at(-1)]) {
                    assert.ok(g.points.some(p => Math.hypot(p.x - g.cx - end.x, p.y - g.cy - end.y) < 1e-5));
                }
            }
        }
    }
});
