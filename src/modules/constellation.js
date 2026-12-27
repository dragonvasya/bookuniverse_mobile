import { windLayout, drawWind, windRadius } from './wind-rose.js';
import { constellationPattern } from '../data/constellation-patterns.js';
import { bookKey } from '../data/book-library.js';
import { reactionWeight, constellationGroups, THEMES } from '../data/intellectual-map.js';

const WIDTH = 1000;
const atlasFont = size => `400 ${size}px "DejaVu Sans", sans-serif`;
const TRACKING = .30;
const LABEL_COLOR = '#ffffff';
// Use the current projected scale, including intermediate frames of a slider change.
const labelOpacity = scale => Math.max(.56, Math.min(1, .56 + .44 * (scale - .52) / .48));

function measureLabel(context, name, size) {
    context.font = atlasFont(size);
    context.letterSpacing = '0px';
    return context.measureText(name.toUpperCase()).width;
}

// Reduce tracking before shrinking the font for long atlas names.
export function atlasLabelSize(preferred, width, emWidth, length) {
    const spacing = Math.max(.09, Math.min(TRACKING, (width / preferred - emWidth) / length));
    return { spacing, size: Math.min(preferred, width / (emWidth + length * spacing)) };
}

function noise(index) {
    const value = Math.sin(index * 12.9898 + 54.233) * 43758.5453;
    return value - Math.floor(value);
}

// Camera looks along +Z. Thematic share sets distance, independently of the
// weight of a single book. Tilt each plane before projecting its vertices.
function projectPlane(depth, index, radius, fixedPlane) {
    const tilt = fixedPlane ? .39 : .28 + .26 * depth;
    const yaw = (index % 2 ? -1 : 1) * (fixedPlane ? .21 : .13 + .18 * depth);
    const focal = 700;
    const z = focal * depth * .93;
    const scale = focal / (focal + z);
    function project({ x, y }) {
        const dx = radius * x * Math.cos(yaw);
        const dy = radius * (y * Math.cos(tilt) + x * Math.sin(yaw) * Math.sin(tilt));
        const dz = radius * (y * Math.sin(tilt) - x * Math.sin(yaw) * Math.cos(tilt));
        const k = fixedPlane ? scale * focal / (focal + dz) : focal / (focal + z + dz);
        return { x: dx * k, y: dy * k, k };
    }
    return { scale, z, project };
}

// The area describes the enclosing rectangle of a fully populated figure.
// Keep a narrower range of motion for the outline than for star brightness.
const skyAreas = { 'Свобода': .50, 'Самореализация': .32, 'Мораль': .25 };
const skyZoom = scale => .68 + .36 * scale;

function sharedSky(groups, anchors, columns, unit) {
    const rows = Math.ceil(Object.keys(THEMES).length / columns);
    const height = columns === 2 ? Math.max(1280, Math.ceil(rows * 35 * unit)) : 880;
    const cell = WIDTH / columns;
    const pitch = height / rows;
    const ordered = groups.map(group => {
        if (!anchors.has(group.name)) anchors.set(group.name, { slot: anchors.size });
        const anchor = anchors.get(group.name);
        // Fill separated rows first, leaving gaps for themes appearing in the forecast.
        const row = Math.floor(anchor.slot / columns);
        const lane = row < Math.ceil(rows / 2) ? 2 * row : 2 * (row - Math.ceil(rows / 2)) + 1;
        const col = anchor.slot % columns;
        group.labelX = (col + .5) * cell;
        group.labelY = (lane + .5) * pitch;
        group.textWidth = Math.min(cell - 14, group.labelWidth);
        group.labelWidth = cell - 14;
        return { group, anchor };
    }).sort((a, b) => a.anchor.slot - b.anchor.slot);
    const occupied = [];
    for (const { group, anchor } of ordered) {
        const { outline, scale, points, lines } = group;
        const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
        const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
        const area = skyAreas[group.name] ?? .10 + .12 * noise(group.name.codePointAt(0) + group.name.length);
        const factor = Math.min(Math.sqrt(area * WIDTH * height / (w * h)),
            (WIDTH - 80) / (w * skyZoom(1)), (height - 80) / (h * skyZoom(1)));
        const zoom = factor * skyZoom(scale);
        group.windZoom = zoom;
        const left = 38 - Math.min(...xs) * factor * skyZoom(1);
        const right = WIDTH - 38 - Math.max(...xs) * factor * skyZoom(1);
        const top = 38 - Math.min(...ys) * factor * skyZoom(1);
        const bottom = height - 38 - Math.max(...ys) * factor * skyZoom(1);
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const x = clamp(group.labelX, left, right);
        const y = clamp(group.labelY + (group.labelY < height / 2 ? 1 : -1) * h * factor * .27, top, bottom);
        // Move the whole figure, never individual vertices. Cache the centre during scrubbing.
        if (anchor.columns !== columns || anchor.height !== height) {
            let best = Infinity;
            for (let i = 0; i < 100; i++) {
                const cx = clamp(x + (i ? noise(anchor.slot * 170 + i) - .5 : 0) * 360, left, right);
                const cy = clamp(y + (i ? noise(anchor.slot * 170 + i + 70) - .5 : 0) * 360, top, bottom);
                let cost = Math.hypot(cx - x, cy - y);
                for (const point of points) {
                    const px = cx + point.x * zoom, py = cy + point.y * zoom;
                    for (const label of groups) {
                        if (Math.abs(px - label.labelX) > label.textWidth / 2 + 12) continue;
                        const dy = Math.abs(py - label.labelY);
                        if (dy < 16 * unit + 10) cost += 600 + 30 * (16 * unit + 10 - dy);
                    }
                    for (const other of occupied) {
                        const distance = Math.hypot(px - other.x, py - other.y);
                        if (distance < 22 + 6 * unit) cost += 350 + 30 * (22 + 6 * unit - distance);
                    }
                }
                if (cost < best) {
                    best = cost;
                    Object.assign(anchor, { columns, height, cx, cy });
                }
                if (!cost) break;
            }
        }
        group.cx = anchor.cx;
        group.cy = anchor.cy;
        for (const p of points) {
            p.x = group.cx + p.x * zoom;
            p.y = group.cy + p.y * zoom;
            occupied.push(p);
        }
        for (const line of lines) for (const p of line) { p.x *= zoom; p.y *= zoom; }
        // Sparse figures can have no adjacent occupied vertices. Give isolated stars a link.
        const local = points.map(p => ({ x: p.x - group.cx, y: p.y - group.cy }));
        const key = p => p.x.toFixed(5) + ',' + p.y.toFixed(5);
        const linked = new Set(lines.flatMap(line => [key(line[0]), key(line.at(-1))]));
        for (const p of local) {
            if (linked.has(key(p)) || local.length < 2) continue;
            const dist = q => Math.hypot(p.x - q.x, p.y - q.y);
            const nearest = local.filter(q => q !== p).reduce((a, b) => dist(a) < dist(b) ? a : b);
            lines.push([p, nearest]);
            linked.add(key(p));
            linked.add(key(nearest));
        }
    }
    // Small adjustments let captions clear the stars without reflowing on every step.
    for (const { group, anchor } of ordered) {
        if (anchor.labelColumns !== columns) {
            const offsets = [0, -.10, .10, -.20, .20, -.30, .30];
            const clearance = offset => {
                const y = group.labelY + pitch * offset;
                let score = Math.abs(offset) * 10;
                for (const p of occupied) {
                    if (Math.abs(p.x - group.labelX) > group.textWidth / 2 + 10) continue;
                    score += Math.max(0, 14 * unit + 10 - Math.abs(p.y - y));
                }
                return score;
            };
            anchor.offset = offsets.reduce((a, b) => clearance(a) <= clearance(b) ? a : b);
            anchor.labelColumns = columns;
        }
        const maxOffset = Math.max(0, pitch / 2 - 15 * unit - 14);
        group.labelY += Math.sign(anchor.offset) * Math.min(maxOffset, pitch * Math.abs(anchor.offset));
    }
    return { groups, height, unit };
}

// Sum apparent radii before minimum hit sizes and perspective within each plane.
// The same books must give the same result at any screen width and camera position.
function polarStar(groups) {
    const totals = new Map();
    for (const { name, scale, points } of groups) {
        for (const { key, book, contribution } of points) {
            const radius = Math.sqrt(contribution) * scale;
            const entry = totals.get(key) ?? { key, book, score: 0, peak: 0, count: 0 };
            entry.score += radius;
            entry.count++;
            if (radius > entry.peak) {
                entry.peak = radius;
                entry.theme = name;
            }
            totals.set(key, entry);
        }
    }
    return [...totals.values()].sort((a, b) => b.score - a.score || b.count - a.count ||
        a.key.localeCompare(b.key, 'ru'))[0];
}

export function layout(books, { maxGroups = Infinity, viewport = 620, measure, anchors, rose = false } = {}) {
    const groups = constellationGroups(books).slice(0, maxGroups);
    const columns = viewport < 450 ? 2 : viewport < 680 ? 3 : 4;
    const maxContribution = Math.max(0, ...groups.flatMap(group => group.books.map(entry => entry.contribution))) || 1;
    const order = new Map(books.map((book, index) => [bookKey(book), index]));
    const unit = WIDTH / Math.max(260, viewport);
    const fieldRadius = Math.min(98, 68 + viewport * .055);
    const placed = groups.map((group, index) => {
        const depth = 1 / (1 + (group.share / .115) ** 2);
        const { scale, z, project } = projectPlane(depth, group.name.length, fieldRadius, anchors || rose);
        const visible = group.books.filter(entry => entry.visible)
            .sort((a, b) => order.get(a.key) - order.get(b.key));
        // Reserve vertices for temporarily hidden books so their neighbours never shuffle.
        const keys = anchors || rose ? group.books.map(entry => entry.key).sort((a, b) => order.get(a) - order.get(b))
            : visible.map(entry => entry.key);
        const { points: slots, paths, capacity, vertices } = constellationPattern(group.name, keys, visible.map(entry => entry.key));
        const points = visible.map(entry => {
            const { x, y, k } = project(slots.get(entry.key));
            const size = Math.max(4, Math.min(18 * Math.sqrt(entry.contribution / maxContribution),
                60 / Math.sqrt(visible.length)) * k);
            return { ...entry, size, x, y };
        });
        // Project the arcs as well as the stars so both stay on the same tilted plane.
        const lines = paths.map(({ a, b, center, radius, start, arc }) => {
            if (!center) return [project(a), project(b)];
            return Array.from({ length: 13 }, (_, i) => {
                const angle = start + arc * i / 12;
                return project({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) });
            });
        });
        const extent = points.concat(lines.flat());
        const top = Math.min(0, ...extent.map(p => p.y - (p.size || 0) * 1.65));
        const bottom = Math.max(0, ...extent.map(p => p.y + (p.size || 0) * 1.65));
        const font = Math.max(10 * unit, 22 * (.32 + .68 * scale));
        const textWidth = (measure?.(group.name, font) ?? group.name.length * font * .72)
            + group.name.length * font * TRACKING;
        const labelWidth = Math.min(478, Math.ceil(textWidth + 18));
        const width = Math.max(labelWidth, 2.15 * fieldRadius * scale + 44, 202);
        const gap = Math.max(34, 15 * unit);
        const field = Math.max(90 * scale, bottom - top);
        return { ...group, index, points, lines, capacity, depth, scale, z, font, width, labelWidth,
            outline: anchors || rose ? vertices.map(project) : null,
            field, mid: (bottom + top) / 2, gap };
    });
    if (anchors || rose) {
        anchors ??= new Map();
        const map = { ...sharedSky(placed, anchors, columns, unit), polar: polarStar(placed) };
        return rose ? windLayout(map, anchors) : map;
    }
    // Mix distant and foreground clusters without letting their captions collide.
    const remaining = placed.slice().sort((a, b) => a.z - b.z);
    let y = 15;
    while (remaining.length) {
        const near = remaining.shift();
        const row = [near];
        let free = WIDTH - near.width;
        while (remaining.length && row.length < 4) {
            let next = remaining.length - 1;
            while (next >= 0 && remaining[next].width + 12 > free) next--;
            if (remaining.length === 2 && row.length >= 3) break;
            if (next < 0) break;
            const [item] = remaining.splice(next, 1);
            if (row.length % 2) row.push(item);
            else row.unshift(item);
            free -= item.width;
        }
        if (row.length === 2 && near.index % 2) row.reverse();
        const spacing = free / row.length;
        const tallest = Math.max(...row.map(item => item.field));
        let x = spacing / 2;
        for (const item of row) {
            const { field, mid, gap, width } = item;
            const offset = (tallest - field) * (.16 + .67 * noise(item.index + 4));
            item.cx = x + width / 2;
            item.cy = y + offset + field / 2 - mid;
            item.labelY = y + offset + field + gap;
            for (const point of item.points) {
                point.x += item.cx;
                point.y += item.cy;
            }
            x += width + spacing;
        }
        y = Math.max(...row.map(item => item.labelY + item.gap)) + 18;
    }
    return { groups: placed, height: Math.max(180, Math.ceil(y)), unit };
}

function drawBookLinks(context, groups, selection) {
    const stars = groups.flatMap(group => group.points.filter(p => p.key === selection.key));
    if (stars.length < 2) return;
    const origin = groups.find(group => group.name === selection.theme)
        ?.points.find(p => p.key === selection.key) ?? stars[0];
    context.save();
    context.strokeStyle = '#f1d29ed9';
    context.lineWidth = 2.5;
    context.setLineDash([12, 8]);
    context.beginPath();
    for (const star of stars) {
        if (star === origin) continue;
        context.moveTo(origin.x + (origin.dx ?? 0), origin.y + (origin.dy ?? 0));
        context.lineTo(star.x + (star.dx ?? 0), star.y + (star.dy ?? 0));
    }
    context.stroke();
    context.restore();
}

function drawPolarRays(context, x, y, size) {
    context.save();
    context.translate(x, y);
    context.fillStyle = '#ffe1a0';
    context.shadowColor = '#ffbb54';
    context.shadowBlur = 10;
    for (let i = 0; i < 8; i++) {
        const length = Math.max(31, size * 2.6) * (i % 2 ? .72 : 1);
        context.beginPath();
        context.moveTo(0, -length);
        context.quadraticCurveTo(1.5, -7, 4, 0);
        context.quadraticCurveTo(0, 4, -4, 0);
        context.quadraticCurveTo(-1.5, -7, 0, -length);
        context.fill();
        context.rotate(Math.PI / 4);
    }
    context.restore();
}

function drawSky(context, { groups, height, polar }, selection, drawLabels = true, stepBook, camera = { x: 0, y: 0 }, highlight = '') {
    if (groups[0]?.wind != null && polar) drawWind(context, groups, camera, highlight);
    else {
        const sky = context.createLinearGradient(0, 0, WIDTH, height);
        sky.addColorStop(0, '#11172b');
        sky.addColorStop(.6, '#090e1d');
        sky.addColorStop(1, '#121627');
        context.fillStyle = sky;
        context.fillRect(0, 0, WIDTH, height);
        const haze = context.createRadialGradient(490, height * .43, 0, 490, height * .43, 580);
        haze.addColorStop(0, '#48438848');
        haze.addColorStop(.55, '#28477930');
        haze.addColorStop(1, '#14193300');
        context.fillStyle = haze;
        context.fillRect(0, 0, WIDTH, height);
        for (let i = 0; i < Math.ceil(height / 680) * 210; i++) {
            const radius = .45 + noise(i * 7) * 1.25;
            context.fillStyle = i % 13 ? '#c2d2ff50' : '#dce6ffab';
            context.beginPath();
            context.arc(noise(i * 2) * WIDTH - camera.x * radius * 5, (Math.floor(i / 210) + noise(i * 3 + 6)) * 680 - camera.y * radius * 4, radius, 0, Math.PI * 2);
            context.fill();
        }

    }
    if (selection) drawBookLinks(context, groups, selection);
    const layers = [...groups].sort((a, b) =>
        Number(a.name === highlight) - Number(b.name === highlight) || b.z - a.z);
    for (const group of layers) {
        const lit = group.name === highlight;
        const { color, cx, cy, points, lines, scale } = group;
        context.save();
        context.translate(group.dx || 0, group.dy || 0);
        if (lit) {
            context.save();
            context.translate(cx, cy);
            context.strokeStyle = color;
            context.globalAlpha = .78 * Math.min(1, Math.sqrt(32 / Math.max(1, lines.length)));
            context.lineWidth = 1.6 + 1.6 * scale;
            context.shadowColor = color;
            context.shadowBlur = 6;
            context.beginPath();
            for (const line of lines) {
                context.moveTo(line[0].x, line[0].y);
                for (const p of line.slice(1)) context.lineTo(p.x, p.y);
            }
            context.stroke();
            context.restore();
        }
        for (const { key, book, x, y, size } of points) {
            const selected = key === selection?.key;
            const isPolar = key === polar?.key && group.name === polar.theme;
            context.globalAlpha = selected || lit ? 1 : highlight ? .18 : isPolar || book === stepBook ? 1 : .42 + .58 * scale;
            const light = isPolar ? '#ffcf77' : book.planned ? '#68efff' : color;
            const halo = Math.max(isPolar ? 67 : book.planned ? 27 : 0, size * (lit ? 6 : selected ? 5 : book.planned ? 4.6 : 3.8));
            const glow = context.createRadialGradient(x, y, 0, x, y, halo);
            glow.addColorStop(0, selected ? '#fff2c9f0' : light + 'ee');
            glow.addColorStop(.3, light + '7c');
            glow.addColorStop(1, light + '00');
            context.fillStyle = glow;
            context.fillRect(x - halo, y - halo, halo * 2, halo * 2);
            if (isPolar) drawPolarRays(context, x, y, size);
            if (book.planned) {
                context.strokeStyle = '#92faff';
                context.lineWidth = 2.4;
                context.beginPath();
                context.arc(x, y, Math.max(10, size * 1.72), 0, Math.PI * 2);
                context.stroke();
                if (book === stepBook) {
                    context.strokeStyle = '#fff4d2';
                    context.beginPath();
                    context.arc(x, y, Math.max(10, size * 1.72) + 6, 0, Math.PI * 2);
                    context.stroke();
                }
            }
            context.fillStyle = selected ? '#fff0ce' : light;
            context.beginPath();
            context.moveTo(x, y - size * 1.55);
            context.quadraticCurveTo(x + size * .26, y - size * .26, x + size * 1.25, y);
            context.quadraticCurveTo(x + size * .26, y + size * .26, x, y + size * 1.55);
            context.quadraticCurveTo(x - size * .26, y + size * .26, x - size * 1.25, y);
            context.quadraticCurveTo(x - size * .26, y - size * .26, x, y - size * 1.55);
            context.fill();
            context.fillStyle = '#fff8ed';
            context.beginPath();
            context.arc(x, y, size * .35, 0, Math.PI * 2);
            context.fill();
        }
        context.restore();
    }
    if (!drawLabels) return;
    context.save();
    for (const { name, cx, labelX, labelY, labelWidth, font, scale } of groups) {
        const fit = atlasLabelSize(font, labelWidth, measureLabel(context, name, 100) / 100, name.length);
        context.font = atlasFont(fit.size);
        context.letterSpacing = fit.size * fit.spacing + 'px';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = LABEL_COLOR;
        context.globalAlpha = labelOpacity(scale);
        context.fillText(name.toUpperCase(), labelX ?? cx, labelY, labelWidth);
    }
    context.restore();
}

const charts = new WeakMap();

// Use the full sky projection but omit captions at thumbnail scale.
export function drawMapThumbnail(canvas, books) {
    const map = layout(books, { viewport: 390, rose: true });
    const context = canvas.getContext('2d');
    canvas.width = canvas.height = 432;
    context.scale(canvas.width / WIDTH, canvas.height / map.height);
    drawSky(context, map, null, false);
}

export function drawConstellation(target, books, options = {}) {
    if (!target) return;
    const previous = charts.get(target);
    const motion = previous?.motion ?? { anchors: new Map(), scales: new Map(), shares: new Map(), camera: { x: 0, y: 0 } };
    previous?.dispose();
    const { onSelect, onTheme, stepBook, maxGroups = Infinity } = options;
    let controls, demoPhase;
    let width;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
        if (!target.isConnected) return dispose();
        if (target.clientWidth && width !== target.clientWidth) render();
    });
    function render() {
        width = target.clientWidth;
        const selected = controls?.selected;
        controls?.dispose();
        controls = mountSky(target, books, { onSelect, onTheme, stepBook, maxGroups }, width || 620, selected, motion);
        if (demoPhase) controls.demo(demoPhase);
    }
    function dispose() {
        observer?.disconnect();
        controls?.dispose();
    }
    render();
    observer?.observe(target);
    charts.set(target, { dispose, motion, get selected() { return controls.selected; } });
    const face = atlasFont(16);
    if (document.fonts && !document.fonts.check(face, 'ЗВЁЗДЫ')) {
        document.fonts.load(face, 'ЗВЁЗДЫ').then(() => {
            if (target.isConnected && charts.get(target)?.dispose === dispose) render();
        }).catch(() => {}); // Keep the system fallback if the font is unavailable.
    }
    return { select: (...args) => controls.select(...args), clear: () => controls.clear(),
        demo(phase) { demoPhase = phase; return controls.demo?.(phase); },
        get polar() { return controls.polar; } };
}

function mountSky(target, books, { onSelect, onTheme, stepBook, maxGroups }, viewport, selected, motion) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const map = layout(books, { maxGroups, viewport, rose: true, anchors: motion.anchors, measure(name, font) {
        return measureLabel(context, name, font);
    } });
    const { groups, height } = map;
    canvas.width = WIDTH;
    canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    target.style.aspectRatio = WIDTH + '/' + height;
    const camera = motion.camera;
    let highlight = '';
    let example;
    const paint = () => drawSky(context, map, example ?? selected, !onTheme, stepBook, camera, highlight);
    function illuminate(name) {
        if (highlight === name) return;
        highlight = name;
        for (const group of groups) {
            group.caption?.classList.toggle('is-lit', group.name === name);
            group.caption?.classList.toggle('is-muted', Boolean(name) && group.name !== name);
        }
        paint();
    }
    function dismiss(event) {
        if (!event.target.closest('.thinking-theme-hit')) illuminate('');
    }
    for (const group of groups) {
        group.nodes = [];
        for (const point of group.points) point.dx = point.dy = 0;
    }
    target.replaceChildren(canvas);
    if (!onSelect) {
        paint();
        return { dispose() {} };
    }
    const buttons = [];
    function select(key, theme) {
        const group = groups.find(item => item.name === theme);
        const entry = group?.books.find(item => item.key === key);
        if (!entry) return;
        buttons.forEach(({ button, bookKey }) => button.setAttribute('aria-pressed', String(bookKey === key)));
        selected = { key, theme };
        paint();
        onSelect(entry, group);
    }
    function clear() {
        buttons.forEach(({ button }) => button.setAttribute('aria-pressed', 'false'));
        selected = null;
        paint();
        onSelect(null);
    }
    for (const [index, { name, color, points, labelY, labelWidth }] of groups.entries()) {
        for (const { book, key, x, y } of points) {
            const star = document.createElement('button');
            star.type = 'button';
            star.className = 'thinking-star-hit';
            star.style.left = `${100 * x / WIDTH}%`;
            star.style.top = `${100 * y / height}%`;
            star.style.setProperty('--star-color', color);
            star.title = `${book.title} · ${name}${book.planned ? ' · Хочу прочитать' : ''}`;
            if (map.polar?.key === key && map.polar.theme === name) star.title += ' · Полярная звезда';
            star.setAttribute('aria-label', star.title);
            star.addEventListener('click', event => {
                if (!event.detail) return select(key, name);
                // On small screens several touch targets can overlap.
                const box = target.getBoundingClientRect();
                const px = (event.clientX - box.left) * WIDTH / box.width;
                const py = (event.clientY - box.top) * height / box.height;
                let best = Infinity;
                let nearest;
                for (const group of groups) for (const p of group.points) {
                    const distance = Math.hypot(p.x + p.dx - px, p.y + p.dy - py);
                    if (distance < best) { best = distance; nearest = { key: p.key, name: group.name }; }
                }
                select(nearest.key, nearest.name);
            });
            buttons.push({ button: star, bookKey: key });
            star.setAttribute('aria-pressed', String(selected?.key === key));
            groups[index].nodes.push(star);
            target.appendChild(star);
        }
        if (onTheme) {
            const caption = document.createElement('div');
            caption.className = 'thinking-sky-label';
            caption.style.left = 100 * groups[index].labelX / WIDTH + '%';
            caption.style.top = `${100 * labelY / height}%`;
            caption.style.setProperty('--label-size', groups[index].font / 10 + 'cqw');
            caption.style.width = `${100 * labelWidth / WIDTH}%`;
            caption.style.setProperty('--star-color', LABEL_COLOR);
            const label = document.createElement('button');
            label.type = 'button';
            label.className = 'thinking-theme-hit';
            label.textContent = name;
            label.setAttribute('aria-label', `Все книги темы «${name}»`);
            let touch = false;
            label.addEventListener('pointerdown', event => { touch = event.pointerType === 'touch'; });
            label.addEventListener('pointerenter', event => {
                if (event.pointerType !== 'touch') illuminate(name);
            });
            label.addEventListener('pointerleave', event => {
                if (event.pointerType !== 'touch' && highlight === name) illuminate('');
            });
            label.addEventListener('focus', () => {
                if (!touch && label.matches(':focus-visible')) illuminate(name);
            });
            label.addEventListener('blur', () => { if (highlight === name) illuminate(''); });
            label.addEventListener('click', event => {
                if (touch && event.detail && highlight !== name) {
                    illuminate(name);
                    return;
                }
                illuminate('');
                onTheme(name);
            });
            caption.appendChild(label);
            groups[index].caption = caption;
            groups[index].emWidth = measureLabel(context, name, 100) / 100;
            groups[index].nodes.push(caption);
            target.appendChild(caption);
        }
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const transitions = groups.map(group => ({
        group, previousShare: motion.shares.get(group.name) ?? group.share, from: motion.scales.get(group.name) ?? group.scale * .8, to: group.scale,
        stars: group.points.map(p => [p.x - group.cx, p.y - group.cy, p.size]),
        lines: group.lines,
    }));
    const animate = !reduced && motion.scales.size && transitions.some(t => t.from !== t.to);
    const start = performance.now();
    let frame;
    function tick(now) {
        frame = null;
        const progress = animate ? Math.min(1, Math.max(0, (now - start) / 460)) : 1;
        for (const { group, previousShare, from, to, stars, lines } of transitions) {
            // Start each interrupted transition at the last painted scale.
            const scale = to + (from - to) * (1 - progress) ** 3;
            motion.scales.set(group.name, scale);
            group.windShare = group.share + (previousShare - group.share) * (1 - progress) ** 3;
            motion.shares.set(group.name, group.windShare);
            group.scale = scale;
            group.z = 700 * (1 / scale - 1);
            const ratio = windRadius(scale) / windRadius(to);
            const shift = (scale - .73) * 42;
            group.dx = camera.x * shift;
            group.dy = camera.y * shift * .75;
            group.lines = ratio === 1 ? lines : lines.map(line => line.map(p => ({ x: p.x * ratio, y: p.y * ratio })));
            group.points.forEach((p, index) => {
                const [x, y, size] = stars[index];
                p.x = group.cx + x * ratio;
                p.y = group.cy + y * ratio;
                p.size = size * scale / to;
                p.dx = group.dx;
                p.dy = group.dy;
                const node = group.nodes[index];
                node.style.left = 100 * p.x / WIDTH + '%';
                node.style.top = 100 * p.y / height + '%';
            });
            if (group.caption) {
                group.caption.style.setProperty('--label-opacity', labelOpacity(scale).toFixed(4));
                group.caption.style.top = 100 * (group.labelY + (scale - .75) * 18) / height + '%';
                const nearFont = Math.max(11.5, Math.min(15, 23 / map.unit));
                const farFont = Math.max(10, nearFont * .68);
                const font = farFont + (nearFont - farFont) * (scale - .5) * 2;
                const fit = atlasLabelSize(font, group.labelWidth / map.unit, group.emWidth, group.name.length);
                group.caption.style.setProperty('--label-size', fit.size.toFixed(3) + 'px');
                group.caption.style.setProperty('--atlas-spacing', fit.spacing.toFixed(4) + 'em');
            }
            const offset = group.dx / map.unit + 'px ' + group.dy / map.unit + 'px';
            for (const node of group.nodes) node.style.translate = offset;
        }
        paint();
        if (progress < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
    target.addEventListener('pointerdown', dismiss);
    function move(event) {
        if (event.pointerType === 'touch' || event.buttons || event.target.closest('button')) return;
        const box = target.getBoundingClientRect();
        const reset = event.type === 'pointerleave';
        camera.x = reset ? 0 : 2 * (event.clientX - box.left) / box.width - 1;
        camera.y = reset ? 0 : 2 * (event.clientY - box.top) / box.height - 1;
        if (!frame) frame = requestAnimationFrame(tick);
    }
    if (!reduced) {
        target.addEventListener('pointermove', move);
        target.addEventListener('pointerleave', move);
    }
    // Paint the example without changing selection, ARIA state or poster contents.
    function demo(phase) {
        const group = groups.find(g => g.lines.length && g.points.some(p => p.key === map.polar?.key))
            ?? groups.find(g => g.lines.length) ?? groups.find(g => g.points.length);
        if (!group) return;
        const point = group.points.find(p => p.key === map.polar?.key) ?? group.points[0];
        const node = group.nodes[group.points.indexOf(point)];
        node.classList.toggle('is-demo-star', phase === 'star');
        example = phase === 'star' ? { key: point.key, theme: group.name } : null;
        const name = phase === 'theme' ? group.name : '';
        if (highlight === name) paint();
        else illuminate(name);
        return { title: point.book.title, theme: group.name, bottom: group.cy < height / 2 };
    }
    return { select, clear, demo, polar: map.polar, get selected() { return selected; }, dispose() {
        cancelAnimationFrame(frame);
        target.removeEventListener('pointerdown', dismiss);
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerleave', move);
    } };
}

export function downloadBlob(blob, filename) {
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

function fitText(context, text, maxWidth) {
    if (context.measureText(text).width <= maxWidth) return text;
    const characters = Array.from(text);
    while (characters.length && context.measureText(characters.join('') + '…').width > maxWidth) characters.pop();
    return characters.join('') + '…';
}

// Crop the projected sky around the highlighted stars, including the full sweep of any arcs.
// A uniform zoom preserves the geometry, while star sizes stay legible in the small print.
export function posterCloseup(map, focus, height) {
    const extent = focus.points.concat(focus.lines.flat().map(p => ({ x: focus.cx + p.x, y: focus.cy + p.y })));
    const xs = extent.map(p => p.x), ys = extent.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    const zoom = Math.min((WIDTH - 180) / Math.max(1, right - left), (height - 150) / Math.max(1, bottom - top), 8);
    const x = value => WIDTH / 2 + (value - (left + right) / 2) * zoom;
    const y = value => height / 2 + (value - (top + bottom) / 2) * zoom;
    const groups = map.groups.map(group => ({
        ...group, cx: x(group.cx), cy: y(group.cy),
        points: group.points.map(p => ({
            ...p, x: x(p.x), y: y(p.y), size: group === focus ? Math.max(9, p.size * 1.35) : p.size,
        })).filter(p => p.x > -100 && p.x < WIDTH + 100 && p.y > -100 && p.y < height + 100),
        lines: group === focus ? group.lines.map(line => line.map(p => ({ x: p.x * zoom, y: p.y * zoom }))) : [],
    }));
    return { groups, height };
}

function drawCloseup(context, map, group, x, y, width, height) {
    const ratio = width / WIDTH;
    const sky = posterCloseup(map, group, (height - 48) / ratio);
    context.save();
    context.translate(x, y);
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    context.save();
    context.scale(ratio, ratio);
    drawSky(context, sky, null, false, undefined, undefined, group.name);
    context.restore();
    context.fillStyle = '#121627';
    context.fillRect(0, height - 48, width, 48);
    context.fillStyle = LABEL_COLOR;
    context.font = atlasFont(17);
    context.letterSpacing = 17 * TRACKING + 'px';
    context.textAlign = 'center';
    context.fillText(group.name.toUpperCase(), width / 2, height - 19, width - 28);
    context.strokeStyle = '#566484';
    context.strokeRect(.5, .5, width - 1, height - 1);
    context.restore();
}

export async function renderPoster(books, chart) {
    const active = charts.get(chart);
    const selection = active?.selected;
    const viewport = chart?.clientWidth || WIDTH;
    // Keep screen positions without mutating the live forecast or adding unread books to the PNG.
    const anchors = new Map(Array.from(active?.motion.anchors ?? [], ([name, anchor]) => [name, { ...anchor }]));
    await document.fonts?.load(atlasFont(22), 'ЗВЁЗДЫ').catch(() => {});
    await document.fonts?.ready;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const map = layout(books, { viewport, anchors, rose: true, measure: (name, font) => measureLabel(context, name, font) });
    for (const group of map.groups) {
        group.font = 16 + 7 * group.scale;
        group.labelY += (group.scale - .75) * 18;
    }
    const featured = map.groups.filter(group => group.lines.length).slice(0, 6);
    const columns = featured.length <= 2 || featured.length === 4 ? 2 : 3;
    const gap = 20;
    const tileWidth = (WIDTH - gap * (columns - 1)) / columns;
    const tileHeight = columns === 2 ? 286 : 252;
    const rows = Math.ceil(featured.length / columns);
    const galleryTop = 304 + map.height + 86;
    const galleryBottom = rows ? galleryTop + rows * (tileHeight + gap) - gap : 304 + map.height;
    canvas.width = 1080;
    const split = Math.ceil(books.length / 2);
    const listStart = galleryBottom + 112;
    canvas.height = Math.max(1350, listStart + 72 + split * 35);
    if (canvas.height > 16000) return false;
    context.fillStyle = '#101421';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#e8ca9e';
    context.font = '600 21px Inter, sans-serif';
    context.fillText('АВИАРЕЖИМ  /  ИНТЕЛЛЕКТУАЛЬНЫЕ БИОГРАФИИ', 52, 65);
    context.fillStyle = '#f6f0e2';
    context.font = '700 58px Georgia, serif';
    context.fillText('Из чего состоит', 48, 143);
    context.fillText('моё мышление?', 48, 211);
    context.fillStyle = '#c1c8db';
    context.font = '26px Inter, sans-serif';
    if (map.polar) {
        context.fillStyle = '#ffdc99';
        context.fillText(fitText(context, '✴  Полярная звезда · «' + map.polar.book.title + '»', 975), 52, 260);
    } else context.fillText('Моя карта книжных влияний', 52, 260);

    context.save();
    context.translate(40, 304);
    context.beginPath();
    context.rect(0, 0, WIDTH, map.height);
    context.clip();
    drawSky(context, map, selection);
    context.restore();
    context.strokeStyle = '#566484';
    context.strokeRect(40, 304, 1000, map.height);

    context.fillStyle = '#f6f0e2';
    context.font = 'bold 34px Georgia, serif';
    if (rows) context.fillText('Главные созвездия', 42, galleryTop - 28);
    featured.forEach((group, index) => {
        const row = Math.floor(index / columns);
        const count = Math.min(columns, featured.length - row * columns);
        const x = 40 + ((columns - count) / 2 + index % columns) * (tileWidth + gap);
        drawCloseup(context, map, group, x, galleryTop + row * (tileHeight + gap), tileWidth, tileHeight);
    });
    context.fillText('Книги на карте', 42, listStart - 52);
    books.forEach((book, index) => {
        const x = index < split ? 54 : 560;
        const y = listStart + (index % split) * 35;
        context.fillStyle = '#e8ca9e';
        context.beginPath();
        context.arc(x, y - 6, 4 + reactionWeight(book), 0, Math.PI * 2);
        context.fill();
        context.font = '23px Inter, sans-serif';
        context.fillStyle = '#e8ecf8';
        context.fillText(fitText(context, book.title, 445), x + 17, y);
    });
    context.font = '20px Inter, sans-serif';
    context.fillStyle = '#a1aac1';
    context.fillText('Книжная Вселенная · Созвездия', 54, canvas.height - 23);
    return canvas;
}

export async function downloadPoster(books, chart) {
    const canvas = await renderPoster(books, chart);
    if (!canvas) return false;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    downloadBlob(blob, 'моя-интеллектуальная-карта.png');
    return true;
}
