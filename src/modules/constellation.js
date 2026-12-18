import { reactionWeight, themeGroups } from '../data/intellectual-map.js';

const WIDTH = 1000;
const formatShare = new Intl.NumberFormat('ru', { style: 'percent', maximumFractionDigits: 1 }).format;
const formatPoints = new Intl.NumberFormat('ru', { maximumFractionDigits: 3 }).format;

function noise(index) {
    const value = Math.sin(index * 12.9898 + 54.233) * 43758.5453;
    return value - Math.floor(value);
}

function layout(books, { columns = 2, maxGroups = Infinity } = {}) {
    const groups = themeGroups(books).slice(0, maxGroups);
    columns = Math.min(columns, Math.max(1, groups.length));
    const cellWidth = WIDTH / columns;
    const maxRadius = columns === 1 ? 220 : cellWidth * .36;
    const rowHeight = maxRadius * 2 + 110;
    const height = Math.max(rowHeight, Math.ceil(groups.length / columns) * rowHeight);
    const maxScore = groups[0]?.score ?? 1;
    const maxContribution = Math.max(0, ...groups.flatMap(group => group.books.map(entry => entry.contribution))) || 1;
    const placed = groups.map((group, groupIndex) => {
        const row = Math.floor(groupIndex / columns);
        const rowSize = Math.min(groups.length - row * columns, columns);
        const cx = (groupIndex % columns + .5) * cellWidth + (columns - rowSize) * cellWidth / 2;
        const cy = row * rowHeight + maxRadius + 15;
        const radius = maxRadius * Math.sqrt(group.score / maxScore);
        const visible = group.books.filter(entry => entry.visible);
        const points = visible.map((entry, index) => {
            const size = 24 * Math.sqrt(entry.contribution / maxContribution);
            const ring = Math.max(0, index - 1);
            const angle = visible.length <= 8
                ? ring * 2 * Math.PI / Math.max(1, visible.length - 1) - 1.4 + groupIndex * .32
                : ring * 2.399963 + groupIndex * .35;
            const distance = index === 0 ? 0 : (radius - size - 12) * (visible.length <= 8 ? .85 : Math.sqrt(index / (visible.length - 1)));
            return {
                ...entry,
                size,
                x: cx + Math.cos(angle) * Math.max(0, distance),
                y: cy + Math.sin(angle) * Math.max(0, distance),
            };
        });
        return {
            ...group, cx, cy, radius, points,
            labelY: row * rowHeight + maxRadius * 2 + 50,
            labelWidth: cellWidth - 22,
        };
    });
    return { groups: placed, height };
}

function drawSky(context, { groups, height }, selectedKey = '') {
    const sky = context.createLinearGradient(0, 0, WIDTH, height);
    sky.addColorStop(0, '#141b33');
    sky.addColorStop(.65, '#111626');
    sky.addColorStop(1, '#18192c');
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, height);
    context.strokeStyle = '#9fb5ed12';
    context.lineWidth = 1;
    for (let x = 40; x < WIDTH; x += 46) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
    }
    for (let y = 20; y < height; y += 46) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(WIDTH, y);
        context.stroke();
    }
    for (let i = 0; i < Math.ceil(height / 680 * 155); i++) {
        const radius = .5 + noise(i * 7) * 1.4;
        context.fillStyle = i % 11 ? '#c2d2ff57' : '#e7edffac';
        context.beginPath();
        context.arc(noise(i * 2) * WIDTH, noise(i * 3 + 6) * height, radius, 0, Math.PI * 2);
        context.fill();
    }

    for (const { color, cx, cy, radius, points } of groups) {
        context.beginPath();
        context.arc(cx, cy, radius, 0, Math.PI * 2);
        context.fillStyle = color + '0b';
        context.fill();
        context.strokeStyle = color + '52';
        context.lineWidth = 2;
        context.stroke();
        context.strokeStyle = color + '85';
        context.lineWidth = 2;
        points.forEach(({ x, y }, index) => {
            if (!index) return;
            const from = points.slice(0, index).reduce((nearest, point) =>
                Math.hypot(x - point.x, y - point.y) < Math.hypot(x - nearest.x, y - nearest.y) ? point : nearest);
            context.beginPath();
            context.moveTo(from.x, from.y);
            context.lineTo(x, y);
            context.stroke();
        });
    }

    if (selectedKey) {
        const related = groups.flatMap(group => group.points.filter(point => point.key === selectedKey));
        context.strokeStyle = '#f1d29ed9';
        context.lineWidth = 3;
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

    for (const { name, color, cx, points, labelWidth, labelY, share } of groups) {
        for (const { key, x, y, size } of points) {
            const glow = context.createRadialGradient(x, y, 0, x, y, size * 3.3);
            glow.addColorStop(0, color + '9b');
            glow.addColorStop(1, color + '00');
            context.fillStyle = glow;
            context.fillRect(x - size * 3.3, y - size * 3.3, size * 6.6, size * 6.6);
            context.fillStyle = color;
            context.beginPath();
            context.moveTo(x, y - size * 1.55);
            context.quadraticCurveTo(x + size * .26, y - size * .26, x + size * 1.25, y);
            context.quadraticCurveTo(x + size * .26, y + size * .26, x, y + size * 1.55);
            context.quadraticCurveTo(x - size * .26, y + size * .26, x - size * 1.25, y);
            context.quadraticCurveTo(x - size * .26, y - size * .26, x, y - size * 1.55);
            context.fill();
            context.fillStyle = '#fff8ed';
            context.beginPath();
            context.arc(x, y, size * .28, 0, Math.PI * 2);
            context.fill();
            if (selectedKey && key === selectedKey) {
                context.beginPath();
                context.arc(x, y, size * 1.9 + 4, 0, Math.PI * 2);
                context.strokeStyle = '#fff4d8';
                context.lineWidth = 3;
                context.stroke();
            }
        }
        context.font = '600 34px Inter, sans-serif';
        context.textAlign = 'center';
        context.fillStyle = color;
        context.fillText(name, cx, labelY, labelWidth);
        context.font = '27px Inter, sans-serif';
        context.fillStyle = '#c1cadf';
        context.fillText(formatShare(share), cx, labelY + 34, labelWidth);
    }
}

export function drawConstellation(target, books, { onSelect, onTheme, columns = 2, maxGroups = Infinity } = {}) {
    if (!target) return;
    const map = layout(books, { columns, maxGroups });
    const { groups, height } = map;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    target.style.aspectRatio = WIDTH + '/' + height;
    const context = canvas.getContext('2d');
    drawSky(context, map);
    target.replaceChildren(canvas);
    if (!onSelect) return;
    const buttons = [];
    function select(key, theme) {
        const group = groups.find(item => item.name === theme);
        const entry = group?.books.find(item => item.key === key);
        if (!entry) return;
        buttons.forEach(({ button, bookKey }) => button.setAttribute('aria-pressed', String(bookKey === key)));
        drawSky(context, map, key);
        onSelect(entry, group);
    }
    function clear() {
        buttons.forEach(({ button }) => button.setAttribute('aria-pressed', 'false'));
        drawSky(context, map);
        onSelect(null);
    }
    for (const { name, color, points, cx, labelY, labelWidth, share } of groups) {
        for (const { book, key, contribution, x, y } of points) {
            const star = document.createElement('button');
            star.type = 'button';
            star.className = 'thinking-star-hit';
            star.style.left = `${100 * x / WIDTH}%`;
            star.style.top = `${100 * y / height}%`;
            star.style.setProperty('--star-color', color);
            star.title = `${book.title} · ${name} · ${formatPoints(contribution)}`;
            star.setAttribute('aria-label', star.title);
            star.addEventListener('click', () => select(key, name));
            buttons.push({ button: star, bookKey: key });
            star.setAttribute('aria-pressed', 'false');
            target.appendChild(star);
        }
        if (onTheme) {
            const label = document.createElement('button');
            label.type = 'button';
            label.className = 'thinking-theme-hit';
            label.style.left = `${100 * cx / WIDTH}%`;
            label.style.top = `${100 * (labelY + 4) / height}%`;
            label.style.width = `${100 * labelWidth / WIDTH}%`;
            label.setAttribute('aria-label', `Все книги темы «${name}» · ${formatShare(share)}`);
            label.addEventListener('click', () => onTheme(name));
            target.appendChild(label);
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
