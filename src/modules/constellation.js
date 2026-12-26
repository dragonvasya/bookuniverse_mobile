import { constellationPattern } from '../data/constellation-patterns.js';
import { bookKey } from '../data/book-library.js';
import { reactionWeight, constellationGroups } from '../data/intellectual-map.js';
import { infoButton } from './map-info.js';

const WIDTH = 1000;

function noise(index) {
    const value = Math.sin(index * 12.9898 + 54.233) * 43758.5453;
    return value - Math.floor(value);
}

function layout(books, { columns = 2, maxGroups = Infinity } = {}) {
    const groups = constellationGroups(books).slice(0, maxGroups);
    columns = Math.min(columns, Math.max(1, groups.length));
    const cellWidth = WIDTH / columns;
    const maxRadius = columns === 1 ? 160 : cellWidth * .235;
    const rowHeight = Math.ceil(maxRadius * 2 + 125);
    const height = Math.max(rowHeight, Math.ceil(groups.length / columns) * rowHeight);
    const maxScore = groups[0]?.score ?? 1;
    const maxContribution = Math.max(0, ...groups.flatMap(group => group.books.map(entry => entry.contribution))) || 1;
    const order = new Map(books.map((book, index) => [bookKey(book), index]));
    const placed = groups.map((group, groupIndex) => {
        const row = Math.floor(groupIndex / columns);
        const rowSize = Math.min(groups.length - row * columns, columns);
        const labelWidth = cellWidth * .78;
        const horizontalShift = Math.sin(row * 2.1 + .8) * cellWidth * .13 + (noise(groupIndex * 3 + 12) - .5) * cellWidth * .08;
        const verticalShift = Math.sin(groupIndex * 2.7 + row * 1.8 - .9) * 25;
        const center = (groupIndex % columns + .5) * cellWidth + (columns - rowSize) * cellWidth / 2 + horizontalShift;
        const cx = Math.max(labelWidth / 2 + 8, Math.min(WIDTH - labelWidth / 2 - 8, center));
        const cy = row * rowHeight + maxRadius + 27 + verticalShift;
        const radius = (maxRadius - 14) * (.62 + .38 * Math.sqrt(group.score / maxScore));
        const visible = group.books.filter(entry => entry.visible)
            .sort((a, b) => order.get(a.key) - order.get(b.key));
        const { points: slots, paths, capacity } = constellationPattern(group.name, visible.map(entry => entry.key));
        const points = visible.map(entry => {
            const slot = slots.get(entry.key);
            const size = Math.min(15 * Math.sqrt(entry.contribution / maxContribution),
                radius * .52 / Math.sqrt(visible.length));
            return { ...entry, size, x: cx + slot.x * radius, y: cy + slot.y * radius };
        });
        return {
            ...group, cx, cy, radius, points, paths, capacity,
            labelY: Math.max(cy, ...points.map(point => point.y + point.size * 1.55)) + 33,
            labelWidth,
        };
    });
    return { groups: placed, height };
}

function drawSky(context, { groups, height }, selectedKey = '', drawLabels = true, stepBook) {
    const sky = context.createLinearGradient(0, 0, WIDTH, height);
    sky.addColorStop(0, '#11172b');
    sky.addColorStop(.6, '#090e1d');
    sky.addColorStop(1, '#121627');
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, height);
    for (let i = 0; i < Math.ceil(height / 680 * 210); i++) {
        const radius = .45 + noise(i * 7) * 1.25;
        context.fillStyle = i % 13 ? '#c2d2ff50' : '#dce6ffab';
        context.beginPath();
        context.arc(noise(i * 2) * WIDTH, noise(i * 3 + 6) * height, radius, 0, Math.PI * 2);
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
            context.moveTo(nearest.x, nearest.y);
            context.lineTo(point.x, point.y);
            context.stroke();
        }
        context.setLineDash([]);
    }

    for (const { name, color, cx, cy, radius, points, paths, capacity, labelWidth, labelY } of groups) {
        context.save();
        context.translate(cx, cy);
        context.scale(radius, radius);
        context.strokeStyle = color;
        context.globalAlpha = (.22 + .42 * Math.min(1, points.length / capacity))
            * Math.min(1, Math.sqrt(24 / Math.max(1, paths.length)));
        context.lineWidth = 2.2 / radius;
        context.beginPath();
        for (const { a, b, center, radius: r, start, arc } of paths) {
            context.moveTo(a.x, a.y);
            if (center) context.arc(center.x, center.y, r, start, start + arc);
            else context.lineTo(b.x, b.y);
        }
        context.stroke();
        context.restore();
        for (const { key, book, x, y, size } of points) {
            const selected = selectedKey && key === selectedKey;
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
        if (!drawLabels) continue;
        context.font = '600 34px Inter, sans-serif';
        context.textAlign = 'center';
        context.fillStyle = color;
        context.fillText(name, cx, labelY, labelWidth);
    }
}

export function drawConstellation(target, books, { onSelect, onTheme, stepBook, columns = 2, maxGroups = Infinity } = {}) {
    if (!target) return;
    const map = layout(books, { columns, maxGroups });
    const { groups, height } = map;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    target.style.aspectRatio = WIDTH + '/' + height;
    const context = canvas.getContext('2d');
    const paint = key => drawSky(context, map, key, !onTheme, stepBook);
    paint();
    target.replaceChildren(canvas);
    if (!onSelect) return;
    const buttons = [];
    function select(key, theme) {
        const group = groups.find(item => item.name === theme);
        const entry = group?.books.find(item => item.key === key);
        if (!entry) return;
        buttons.forEach(({ button, bookKey }) => button.setAttribute('aria-pressed', String(bookKey === key)));
        paint(key);
        onSelect(entry, group);
    }
    function clear() {
        buttons.forEach(({ button }) => button.setAttribute('aria-pressed', 'false'));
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
                const px = (event.clientX - box.left) * WIDTH / box.width;
                const py = (event.clientY - box.top) * height / box.height;
                const distance = point => Math.hypot(point.x - px, point.y - py);
                const nearest = points.reduce((a, b) => distance(a) < distance(b) ? a : b);
                select(nearest.key, name);
            });
            buttons.push({ button: star, bookKey: key });
            star.setAttribute('aria-pressed', 'false');
            target.appendChild(star);
        }
        if (onTheme) {
            const caption = document.createElement('div');
            caption.className = 'thinking-sky-label';
            caption.style.left = `${100 * cx / WIDTH}%`;
            caption.style.top = `${100 * (labelY - 5) / height}%`;
            caption.style.width = `${100 * labelWidth / WIDTH}%`;
            caption.style.setProperty('--star-color', color);
            const label = document.createElement('button');
            label.type = 'button';
            label.className = 'thinking-theme-hit';
            label.textContent = name;
            label.setAttribute('aria-label', `Все книги темы «${name}»`);
            label.addEventListener('click', () => onTheme(name));
            caption.appendChild(label);
            caption.insertAdjacentHTML('beforeend', infoButton('theme-info-' + (groups[index].infoIndex ?? index), `О созвездии «${name}»`));
            target.appendChild(caption);
        }
    }
    return { select, clear };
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
    await document.fonts?.ready;
    const map = layout(books, { columns: 3 });
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    const split = Math.ceil(books.length / 2);
    const listStart = 304 + map.height + 51;
    canvas.height = Math.max(1350, listStart + 72 + split * 35);
    if (canvas.height > 16000) return false;
    const context = canvas.getContext('2d');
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
