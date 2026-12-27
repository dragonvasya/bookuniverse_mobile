import { constellationPattern } from '../data/constellation-patterns.js';
import { bookKey } from '../data/book-library.js';
import { reactionWeight, constellationGroups } from '../data/intellectual-map.js';
import { infoButton } from './map-info.js';

const WIDTH = 1000;
const atlasFont = size => `400 ${size}px "DejaVu Sans", sans-serif`;
const TRACKING = .16;
const LABEL_COLOR = '#ffffff';
// Use the current projected scale, including intermediate frames of a slider change.
const labelOpacity = scale => Math.max(.56, Math.min(1, .56 + .44 * (scale - .52) / .48));

function measureLabel(context, name, size) {
    context.font = atlasFont(size);
    context.letterSpacing = '0px';
    return context.measureText(name.toUpperCase()).width;
}

// Reduce tracking first on narrow screens, keeping the info button inside the cell.
export function atlasLabelSize(preferred, width, emWidth, length) {
    const spacing = Math.max(.04, Math.min(TRACKING, (width / preferred - emWidth) / length));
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

export function layout(books, { maxGroups = Infinity, viewport = 620, measure, anchors } = {}) {
    const groups = constellationGroups(books).slice(0, maxGroups);
    const columns = viewport < 450 ? 2 : viewport < 680 ? 3 : 4;
    const maxContribution = Math.max(0, ...groups.flatMap(group => group.books.map(entry => entry.contribution))) || 1;
    const order = new Map(books.map((book, index) => [bookKey(book), index]));
    const unit = WIDTH / Math.max(260, viewport);
    const fieldRadius = Math.min(98, 68 + viewport * .055);
    const placed = groups.map((group, index) => {
        const depth = 1 / (1 + (group.share / .115) ** 2);
        const { scale, z, project } = projectPlane(depth, group.name.length, fieldRadius, anchors);
        const visible = group.books.filter(entry => entry.visible)
            .sort((a, b) => order.get(a.key) - order.get(b.key));
        // Reserve vertices for temporarily hidden books so their neighbours never shuffle.
        const keys = anchors ? group.books.map(entry => entry.key).sort((a, b) => order.get(a) - order.get(b))
            : visible.map(entry => entry.key);
        const { points: slots, paths, capacity } = constellationPattern(group.name, keys, visible.map(entry => entry.key));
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
        const labelWidth = Math.min(478, Math.ceil(textWidth + 29 * unit + 18));
        const width = Math.max(labelWidth, 2.15 * fieldRadius * scale + 44, 202);
        const gap = Math.max(34, 15 * unit);
        const field = Math.max(90 * scale, bottom - top);
        return { ...group, index, points, lines, capacity, depth, scale, z, font, width, labelWidth,
            field, mid: (bottom + top) / 2, gap };
    });
    if (anchors) {
        // Keep the same cell even when a theme temporarily drops below the visibility threshold.
        const gap = Math.max(30, 16 * unit);
        const pitch = 2 * fieldRadius + gap * 2 + 16;
        let height = 180;
        for (const group of placed) {
            if (!anchors.has(group.name)) anchors.set(group.name, anchors.size);
            const slot = anchors.get(group.name);
            const row = Math.floor(slot / columns);
            const col = slot % columns;
            group.cx = (col + .5) * WIDTH / columns;
            group.cy = row * pitch + fieldRadius + 18 + 14 * noise(slot);
            group.labelWidth = WIDTH / columns - 10;
            group.gap = gap;
            group.radius = fieldRadius;
            for (const point of group.points) {
                point.x += group.cx;
                point.y += group.cy;
            }
            group.labelY = group.cy + fieldRadius * group.scale + gap;
            height = Math.max(height, Math.ceil((row + 1) * pitch + 24));
        }
        return { groups: placed, height, unit };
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

function drawSky(context, { groups, height }, selectedKey = '', drawLabels = true, stepBook, camera = { x: 0, y: 0 }) {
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

    if (selectedKey) {
        const related = groups.flatMap(group => group.points.filter(point => point.key === selectedKey));
        context.strokeStyle = '#f1d29e9b';
        context.lineWidth = 2;
        context.setLineDash([12, 8]);
        for (let index = 1; index < related.length; index++) {
            const point = related[index];
            const nearest = related.slice(0, index).reduce((best, candidate) =>
                Math.hypot(candidate.x - point.x, candidate.y - point.y) < Math.hypot(best.x - point.x, best.y - point.y) ? candidate : best);
            context.beginPath();
            context.moveTo(nearest.x + nearest.dx, nearest.y + nearest.dy);
            context.lineTo(point.x + point.dx, point.y + point.dy);
            context.stroke();
        }
        context.setLineDash([]);
    }

    for (const group of [...groups].sort((a, b) => b.z - a.z)) {
        const { color, cx, cy, points, lines, capacity, scale } = group;
        context.save();
        context.translate(group.dx || 0, group.dy || 0);
        context.save();
        context.translate(cx, cy);
        context.strokeStyle = color;
        context.globalAlpha = (.22 + .42 * Math.min(1, points.length / capacity))
            * Math.min(1, Math.sqrt(24 / Math.max(1, lines.length))) * (.5 + .5 * scale);
        context.lineWidth = 1 + 1.5 * scale;
        context.beginPath();
        for (const line of lines) {
            context.moveTo(line[0].x, line[0].y);
            for (const p of line.slice(1)) context.lineTo(p.x, p.y);
        }
        context.stroke();
        context.restore();
        for (const { key, book, x, y, size } of points) {
            const selected = selectedKey && key === selectedKey;
            context.globalAlpha = selected || book === stepBook ? 1 : .42 + .58 * scale;
            const light = book.planned ? '#68efff' : color;
            const halo = Math.max(book.planned ? 27 : 0, size * (selected ? 5 : book.planned ? 4.6 : 3.8));
            const glow = context.createRadialGradient(x, y, 0, x, y, halo);
            glow.addColorStop(0, selected ? '#fff2c9f0' : light + 'ee');
            glow.addColorStop(.3, light + '7c');
            glow.addColorStop(1, light + '00');
            context.fillStyle = glow;
            context.fillRect(x - halo, y - halo, halo * 2, halo * 2);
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
    for (const { name, cx, labelY, labelWidth, font, scale } of groups) {
        context.font = atlasFont(font);
        context.letterSpacing = font * TRACKING + 'px';
        context.textAlign = 'center';
        context.fillStyle = LABEL_COLOR;
        context.globalAlpha = labelOpacity(scale);
        context.fillText(name.toUpperCase(), cx, labelY, labelWidth);
    }
    context.restore();
}

const charts = new WeakMap();

export function drawConstellation(target, books, options = {}) {
    if (!target) return;
    const previous = charts.get(target);
    const motion = previous?.motion ?? { anchors: new Map(), scales: new Map(), camera: { x: 0, y: 0 } };
    previous?.dispose();
    const { onSelect, onTheme, stepBook, maxGroups = Infinity } = options;
    let controls;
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
    }
    function dispose() {
        observer?.disconnect();
        controls?.dispose();
    }
    render();
    observer?.observe(target);
    charts.set(target, { dispose, motion });
    const face = atlasFont(16);
    if (document.fonts && !document.fonts.check(face, 'ЗВЁЗДЫ')) {
        document.fonts.load(face, 'ЗВЁЗДЫ').then(() => {
            if (target.isConnected && charts.get(target)?.dispose === dispose) render();
        }).catch(() => {}); // Keep the system fallback if the font is unavailable.
    }
    return { select: (...args) => controls.select(...args), clear: () => controls.clear() };
}

function mountSky(target, books, { onSelect, onTheme, stepBook, maxGroups }, viewport, selected = '', motion) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const map = layout(books, { maxGroups, viewport, anchors: onSelect && motion.anchors, measure(name, font) {
        return measureLabel(context, name, font);
    } });
    const { groups, height } = map;
    canvas.width = WIDTH;
    canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    target.style.aspectRatio = WIDTH + '/' + height;
    const camera = motion.camera;
    const paint = () => drawSky(context, map, selected, !onTheme, stepBook, camera);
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
        selected = key;
        paint();
        onSelect(entry, group);
    }
    function clear() {
        buttons.forEach(({ button }) => button.setAttribute('aria-pressed', 'false'));
        selected = '';
        paint();
        onSelect(null);
    }
    for (const [index, { name, color, points, cx, labelY, labelWidth }] of groups.entries()) {
        for (const { book, key, x, y } of points) {
            const star = document.createElement('button');
            star.type = 'button';
            star.className = 'thinking-star-hit';
            star.style.left = `${100 * x / WIDTH}%`;
            star.style.top = `${100 * y / height}%`;
            star.style.setProperty('--star-color', color);
            star.title = `${book.title} · ${name}${book.planned ? ' · Хочу прочитать' : ''}`;
            star.setAttribute('aria-label', star.title);
            star.addEventListener('click', event => {
                if (!event.detail) return select(key, name);
                // On small screens several touch targets can overlap.
                const box = target.getBoundingClientRect();
                const px = (event.clientX - box.left) * WIDTH / box.width - (groups[index].dx || 0);
                const py = (event.clientY - box.top) * height / box.height - (groups[index].dy || 0);
                const distance = point => Math.hypot(point.x - px, point.y - py);
                const nearest = points.reduce((a, b) => distance(a) < distance(b) ? a : b);
                select(nearest.key, name);
            });
            buttons.push({ button: star, bookKey: key });
            star.setAttribute('aria-pressed', String(selected === key));
            groups[index].nodes.push(star);
            target.appendChild(star);
        }
        if (onTheme) {
            const caption = document.createElement('div');
            caption.className = 'thinking-sky-label';
            caption.style.left = `${100 * cx / WIDTH}%`;
            caption.style.top = `${100 * labelY / height}%`;
            caption.style.setProperty('--label-size', groups[index].font / 10 + 'cqw');
            caption.style.width = `${100 * labelWidth / WIDTH}%`;
            caption.style.setProperty('--star-color', LABEL_COLOR);
            const label = document.createElement('button');
            label.type = 'button';
            label.className = 'thinking-theme-hit';
            label.textContent = name;
            label.setAttribute('aria-label', `Все книги темы «${name}»`);
            label.addEventListener('click', () => onTheme(name));
            caption.appendChild(label);
            caption.insertAdjacentHTML('beforeend', infoButton('theme-info-' + (groups[index].infoIndex ?? index), `О созвездии «${name}»`));
            groups[index].caption = caption;
            groups[index].emWidth = measureLabel(context, name, 100) / 100;
            groups[index].nodes.push(caption);
            target.appendChild(caption);
        }
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const transitions = groups.map(group => ({
        group, from: motion.scales.get(group.name) ?? group.scale * .8, to: group.scale,
        stars: group.points.map(p => [p.x - group.cx, p.y - group.cy, p.size]),
        lines: group.lines,
    }));
    const animate = !reduced && motion.scales.size && transitions.some(t => t.from !== t.to);
    const start = performance.now();
    let frame;
    function tick(now) {
        frame = null;
        const progress = animate ? Math.min(1, Math.max(0, (now - start) / 460)) : 1;
        for (const { group, from, to, stars, lines } of transitions) {
            // Start each interrupted transition at the last painted scale.
            const scale = to + (from - to) * (1 - progress) ** 3;
            motion.scales.set(group.name, scale);
            group.scale = scale;
            group.z = 700 * (1 / scale - 1);
            const ratio = scale / to;
            const shift = (scale - .73) * 42;
            group.dx = camera.x * shift;
            group.dy = camera.y * shift * .75;
            group.lines = ratio === 1 ? lines : lines.map(line => line.map(p => ({ x: p.x * ratio, y: p.y * ratio })));
            group.points.forEach((p, index) => {
                const [x, y, size] = stars[index];
                p.x = group.cx + x * ratio;
                p.y = group.cy + y * ratio;
                p.size = size * ratio;
                p.dx = group.dx;
                p.dy = group.dy;
                const node = group.nodes[index];
                node.style.left = 100 * p.x / WIDTH + '%';
                node.style.top = 100 * p.y / height + '%';
            });
            if (group.caption) {
                group.caption.style.setProperty('--label-opacity', labelOpacity(scale).toFixed(4));
                group.caption.style.top = 100 * (group.cy + group.radius * scale + group.gap) / height + '%';
                const nearFont = Math.max(11.5, Math.min(15, 23 / map.unit));
                const farFont = Math.max(10, nearFont * .68);
                const font = farFont + (nearFont - farFont) * (scale - .5) * 2;
                const fit = atlasLabelSize(font, group.labelWidth / map.unit - 30, group.emWidth, group.name.length);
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
    return { select, clear, get selected() { return selected; }, dispose() {
        cancelAnimationFrame(frame);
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

export async function downloadPoster(books) {
    await document.fonts?.load(atlasFont(22), 'ЗВЁЗДЫ').catch(() => {});
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const map = layout(books, { viewport: WIDTH, measure: (name, font) => measureLabel(context, name, font) });
    canvas.width = 1080;
    const split = Math.ceil(books.length / 2);
    const listStart = 304 + map.height + 51;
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
    context.fillText('Моя карта книжных влияний', 52, 260);

    context.save();
    context.translate(40, 304);
    drawSky(context, map);
    context.restore();
    context.strokeStyle = '#566484';
    context.strokeRect(40, 304, 1000, map.height);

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

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    downloadBlob(blob, 'моя-интеллектуальная-карта.png');
    return true;
}
