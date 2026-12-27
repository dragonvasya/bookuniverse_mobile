import test from 'node:test';
import assert from 'node:assert/strict';
import { infoButton, setMapInfo } from '../src/modules/map-info.js';
import { drawConstellation } from '../src/modules/constellation.js';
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
    const context = new Proxy({ fillText(text) {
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
