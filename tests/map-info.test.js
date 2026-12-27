import test from 'node:test';
import assert from 'node:assert/strict';
import { infoButton, setMapInfo } from '../src/modules/map-info.js';
import { drawConstellation, layout, posterCloseup, renderPoster } from '../src/modules/constellation.js';
import { exampleBooks, constellationGroups } from '../src/data/intellectual-map.js';

test('details are opt-in and both controls for a constellation stay in sync', () => {
    assert.match(infoButton('theme-info-0', 'О теме'), /aria-expanded="false"/);
    const details = { open: false };
    const value = { hidden: true };
    const scope = { querySelector: () => details, querySelectorAll: () => [value] };
    const note = { hidden: true, closest: () => scope };
    const controls = [new Map(), new Map()];
    const root = {
        querySelector: () => note,
        querySelectorAll: () => controls.map(item => ({setAttribute: (name, state) => item.set(name, state)}))
    };
    for (const expanded of [true, false]) {
        setMapInfo(root, 'theme-info-0', expanded);
        assert.equal(note.hidden, !expanded);
        assert.equal(value.hidden, !expanded);
        assert.ok(controls.every(item => item.get('aria-expanded') === String(expanded)));
        assert.equal(details.open, true);
    }
});

test('the preview and poster sky draw only theme names, without numerical labels', t => {
    const labels = [];
    const gradient = { addColorStop() {} };
    const context = new Proxy({ measureText: () => ({ width: 500 }), fillText(text) {
        assert.equal(this.fillStyle, '#ffffff');
        assert.ok(this.globalAlpha >= .56 && this.globalAlpha <= 1);
        labels.push(text);
    } }, {
        get: (obj, key) => obj[key] ?? (() => gradient)
    });
    const previous = globalThis.document;
    t.after(() => { globalThis.document = previous; });
    globalThis.document = { createElement: () => ({ setAttribute() {}, getContext: () => context }) };
    drawConstellation({ style: {}, replaceChildren() {} }, exampleBooks);
    assert.deepEqual(labels, constellationGroups(exampleBooks).map(group => group.name.toUpperCase()));
    assert.ok(labels.length > 0);
});

test('poster closeups frame the original stars and keep only the highlighted paths', () => {
    for (const viewport of [325, 610, 1000]) {
        const map = layout(exampleBooks, { viewport, anchors: new Map() });
        const before = JSON.stringify(map);
        for (const focus of map.groups.filter(group => group.lines.length)) {
            const tile = posterCloseup(map, focus, 600);
            const featured = tile.groups.find(g => g.name === focus.name);
            assert.deepEqual(featured.points.map(p => p.key), focus.points.map(p => p.key));
            assert.equal(featured.lines.length, focus.lines.length);
            assert.ok(tile.groups.every(g => g === featured || !g.lines.length));
            for (const line of featured.lines) {
                for (const p of line) {
                    assert.ok(p.x + featured.cx > 0 && p.x + featured.cx < 1000);
                    assert.ok(p.y + featured.cy > 0 && p.y + featured.cy < tile.height);
                }
                for (const end of [line[0], line.at(-1)]) {
                    assert.ok(featured.points.some(p =>
                        Math.hypot(p.x - featured.cx - end.x, p.y - featured.cy - end.y) < 1e-5));
                }
            }
        }
        assert.equal(JSON.stringify(map), before);
    }
});

test('PNG gallery follows the main sky, precedes the books and skips singleton figures', async t => {
    const labels = [];
    const context = new Proxy({
        measureText: text => ({ width: text.length * 11 }),
        fillText: text => labels.push(text),
    }, { get: (obj, key) => obj[key] ?? (() => ({ addColorStop() {} })) });
    const previous = globalThis.document;
    t.after(() => { globalThis.document = previous; });
    globalThis.document = { createElement: () => ({ getContext: () => context }) };
    const canvas = await renderPoster(exampleBooks);
    assert.equal(canvas.width, 1080);
    const leader = layout(exampleBooks, { anchors: new Map() }).polar;
    assert.ok(labels.some(label => label.includes('Полярная звезда') && label.includes(leader.book.title)));
    const start = labels.indexOf('Главные созвездия');
    const end = labels.indexOf('Книги на карте');
    const groups = constellationGroups(exampleBooks);
    assert.ok(start > 0 && end > start);
    assert.deepEqual(labels.slice(start - groups.length, start), groups.map(g => g.name.toUpperCase()));
    assert.deepEqual(labels.slice(start + 1, end), groups.filter(g => g.books.filter(b => b.visible).length >= 2)
        .slice(0, 6).map(g => g.name.toUpperCase()));
    labels.length = 0;
    await renderPoster([exampleBooks[0]]);
    assert.ok(!labels.includes('Главные созвездия'));
    assert.ok(labels.includes(exampleBooks[0].title));
});
