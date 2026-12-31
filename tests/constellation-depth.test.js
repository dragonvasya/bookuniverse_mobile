import test from 'node:test';
import assert from 'node:assert/strict';
import { atlasLabelSize, drawConstellation, layout } from '../src/modules/constellation.js';
import { THEMES, exampleBooks, constellationGroups } from '../src/data/intellectual-map.js';

test('polar star combines visible contributions and changes with the forecast in both directions', () => {
    const first = { title: 'Alpha', theme: 'Наука', tags: {}, reaction: 'read' };
    const broad = { title: 'Beta', theme: 'Мораль', tags: { совесть: 5, призвание: 5 }, reaction: 'read', planned: true };
    const other = { title: 'Gamma', theme: 'Семья', tags: {}, reaction: 'read', planned: true };
    for (const viewport of [325, 610, 920]) {
        const anchors = new Map();
        const sky = books => layout(books, { viewport, anchors });
        assert.equal(sky([]).polar, undefined);
        assert.equal(sky([first]).polar.book, first);
        const preview = sky([first, broad]);
        assert.equal(preview.polar.book, broad);
        assert.equal(preview.polar.count, 2);
        assert.ok(preview.groups.find(g => g.name === preview.polar.theme).points.some(p => p.key === preview.polar.key));
        assert.equal(sky([first, other]).polar.book, first);
        assert.equal(sky([first, other, broad]).polar.book, broad);
        assert.equal(sky([first]).polar.book, first);
        assert.equal(sky([{ ...first, reaction: 'changed' }, broad]).polar.book.title, first.title);
    }
});

test('forecast preserves cells and reverses at the last displayed frame', t => {
    const themes = Object.keys(THEMES);
    const books = Array.from({ length: 10 }, (_, i) => ({
        title: String(i), theme: themes[i % 6], tags: {}, reaction: 'read',
    }));
    const forecast = [...books, { title: 'next', theme: themes[5], tags: {}, reaction: 'changed', planned: true }];
    const anchors = new Map();
    const before = layout(books, { anchors });
    const after = layout(forecast, { anchors });
    assert.notEqual(before.groups[0].name, after.groups[0].name);
    for (const g of before.groups) {
        const next = after.groups.find(item => item.name === g.name);
        assert.deepEqual([g.cx, g.cy], [next.cx, next.cy]);
    }
    let frame;
    let strokes = 0, opened = '';
    const links = [];
    const context = new Proxy({
        stroke() { strokes++; },
        moveTo(x, y) { this.start = [x, y]; },
        lineTo(x, y) { links.push(this.start, [x, y]); },
    }, {
        get: (obj, key) => obj[key] ?? (() => ({ addColorStop() {}, width: 100 })),
    });
    const element = () => ({
        style: { setProperty(key, value) { this[key] = value; } },
        children: [], appendChild(node) { this.children.push(node); },
        replaceChildren(...nodes) { this.children = nodes; },
        classList: { toggle() {} }, setAttribute() {},
        addEventListener(type, fn) { this[type] = fn; }, removeEventListener() {},
        getContext: () => context,
    });
    for (const [key, value] of Object.entries({
        document: { createElement: element }, window: { matchMedia: () => ({ matches: false }) },
        requestAnimationFrame: fn => { frame = fn; return 1; }, cancelAnimationFrame: () => { frame = null; },
    })) {
        const old = globalThis[key];
        t.after(() => { if (old === undefined) delete globalThis[key]; else globalThis[key] = old; });
        globalThis[key] = value;
    }
    const target = element();
    const render = list => drawConstellation(target, list, { onSelect() {}, onTheme(name) { opened = name; } });
    const caption = () => target.children.find(node => node.children[0]?.textContent === themes[5]).style;
    const size = () => parseFloat(caption()['--label-size']);
    const brightness = () => Number(caption()['--label-opacity']);
    const controls = render(books);
    const label = target.children.find(node => node.children[0]?.textContent === themes[0]).children[0];
    controls.select(before.groups[0].points[0].key, themes[0]);
    assert.equal(strokes, 0);
    label.pointerenter({ pointerType: 'mouse' });
    assert.equal(strokes, 1);
    label.pointerleave({ pointerType: 'mouse' });
    assert.equal(strokes, 1);
    label.pointerdown({ pointerType: 'touch' });
    label.click({ detail: 1 });
    assert.equal(opened, '');
    assert.equal(strokes, 2);
    label.click({ detail: 1 });
    assert.equal(opened, themes[0]);
    const initial = size();
    const dim = brightness();
    assert.ok(dim >= .56);
    render(forecast);
    assert.equal(size(), initial);
    assert.equal(brightness(), dim);
    frame(performance.now() + 120);
    const midway = size();
    const brighter = brightness();
    assert.ok(brighter > dim && brighter <= 1);
    assert.ok(midway > initial);
    render(books);
    assert.equal(size(), midway);
    assert.equal(brightness(), brighter);
    frame(performance.now() + 500);
    assert.equal(size(), initial);
    assert.equal(brightness(), dim);

    // Book links originate at the clicked star, even outside the first constellation.
    const shared = { title: 'Shared', theme: 'Наука', reaction: 'read',
        tags: { эксперимент: 5, совесть: 5, призвание: 5 } };
    const chart = element();
    const controlsForBook = drawConstellation(chart, [shared], { onSelect() {}, onTheme() {} });
    const stars = chart.children.filter(node => node.className === 'thinking-star-hit');
    assert.equal(stars.length, 4);
    const height = Number(chart.style.aspectRatio.split('/')[1]);
    const xy = node => [parseFloat(node.style.left) * 10, parseFloat(node.style.top) * height / 100];
    links.length = 0;
    stars[1].click({ detail: 0 });
    assert.equal(links.length, 6);
    [stars[1], stars[0], stars[1], stars[2], stars[1], stars[3]].forEach((star, i) => {
        const [x, y] = xy(star);
        assert.ok(Math.hypot(x - links[i][0], y - links[i][1]) < 1e-6);
    });
    links.length = 0;
    controlsForBook.clear();
    assert.equal(links.length, 0);
});

test('atlas captions use wider tracking and fit a narrow column', () => {
    assert.equal(atlasLabelSize(14, 230, 5, 7).spacing, .30);
    const fit = atlasLabelSize(12, 126, 10.4, 14);
    assert.ok(fit.size * (10.4 + 14 * fit.spacing) <= 126.001);
    assert.ok(fit.size >= 10);
});

test('shared sky preserves different footprints and keeps the projected stars on screen', () => {
    const themes = ['Свобода', 'Самореализация', 'Мораль'];
    const books = Array.from({ length: 51 }, (_, i) =>
        ({ title: String(i), theme: themes[i % 3], tags: {}, reaction: 'read' }));
    for (const viewport of [260, 325, 450, 620, 680, 1000]) {
        const { groups, height } = layout(books, { viewport, anchors: new Map() });
        const areas = groups.map(g => {
            for (const p of g.points) assert.ok(p.x > 0 && p.x < 1000 && p.y > 0 && p.y < height);
            const span = axis => Math.max(...g.points.map(p => p[axis])) - Math.min(...g.points.map(p => p[axis]));
            return span('x') * span('y') / (1000 * height);
        });
        for (const [i, expected] of [.50, .32, .25].entries()) assert.ok(Math.abs(areas[i] - expected) < .045);
    }
});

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
