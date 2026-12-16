import { reactionWeight, themeGroups, THEMES } from '../data/intellectual-map.js';

const WIDTH = 1000;
const HEIGHT = 680;
const ANCHORS = [
    [],
    [[.5, .46]],
    [[.28, .35], [.72, .60]],
    [[.27, .27], [.72, .36], [.48, .70]],
    [[.25, .26], [.74, .29], [.28, .71], [.74, .71]],
    [[.22, .24], [.69, .20], [.50, .48], [.19, .74], [.77, .73]],
    [[.23, .17], [.72, .18], [.28, .46], [.77, .49], [.23, .76], [.71, .78]],
];

function noise(index) {
    const value = Math.sin(index * 12.9898 + 54.233) * 43758.5453;
    return value - Math.floor(value);
}

function layout(books) {
    const groups = themeGroups(books);
    const columns = groups.length <= 9 ? 3 : 4;
    const rows = Math.ceil(groups.length / columns);
    return groups.map((group, groupIndex) => {
        const row = Math.floor(groupIndex / columns);
        const rowSize = Math.min(groups.length - row * columns, columns);
        const [cx, cy] = ANCHORS[groups.length]?.[groupIndex] ??
            [(groupIndex % columns + .5) / rowSize, (row + .42) / rows];
        const radius = groups.length === 1 ? .30 : groups.length <= 3 ? .16 : groups.length <= 6 ? .125 : .085;
        const points = group.books.map((book, index) => {
            const angle = index * 2.399963 + .35 * (groupIndex + 1);
            const distance = index === 0 ? 0 : .29 + .71 * Math.sqrt(index / (group.books.length - 1));
            return {
                book,
                x: (cx + Math.cos(angle) * radius * distance) * WIDTH,
                y: (cy + Math.sin(angle) * radius * .92 * distance) * HEIGHT,
            };
        });
        return { ...group, cx: cx * WIDTH, points, labelWidth: groups.length <= 6 ? 355 : WIDTH / columns - 20 };
    });
}

function drawSky(context, groups, { showLabels = true } = {}) {
    const sky = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    sky.addColorStop(0, '#141b33');
    sky.addColorStop(.65, '#111626');
    sky.addColorStop(1, '#18192c');
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.strokeStyle = '#9fb5ed12';
    context.lineWidth = 1;
    for (let x = 40; x < WIDTH; x += 46) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, HEIGHT);
        context.stroke();
    }
    for (let y = 20; y < HEIGHT; y += 46) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(WIDTH, y);
        context.stroke();
    }
    for (let i = 0; i < 155; i++) {
        const radius = .5 + noise(i * 7) * 1.4;
        context.fillStyle = i % 11 ? '#c2d2ff57' : '#e7edffac';
        context.beginPath();
        context.arc(noise(i * 2) * WIDTH, noise(i * 3 + 6) * HEIGHT, radius, 0, Math.PI * 2);
        context.fill();
    }

    for (const { name, color, cx, points, labelWidth } of groups) {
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

        for (const { book, x, y } of points) {
            const weight = reactionWeight(book);
            const size = 4 + Math.abs(weight) * 2.8;
            const glow = context.createRadialGradient(x, y, 0, x, y, size * 3.3);
            glow.addColorStop(0, color + (weight > 0 ? '9b' : '38'));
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
            if (weight > 0) context.fill();
            else {
                context.strokeStyle = color;
                context.stroke();
            }
            context.fillStyle = '#fff8ed';
            context.beginPath();
            context.arc(x, y, size * .28, 0, Math.PI * 2);
            context.fill();
        }
        if (showLabels) {
            context.font = '600 29px Inter, sans-serif';
            context.textAlign = 'center';
            context.fillStyle = color;
            context.fillText(name, cx, Math.min(HEIGHT - 19, Math.max(...points.map(point => point.y)) + 53), labelWidth);
        }
    }
}

export function drawConstellation(target, books, onSelect, showLabels = true) {
    if (!target) return;
    const groups = layout(books);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.setAttribute('aria-hidden', 'true');
    drawSky(canvas.getContext('2d'), groups, { showLabels });
    target.replaceChildren(canvas);
    if (!onSelect) return;
    const buttons = [];
    for (const { color, points } of groups) {
        for (const { book, x, y } of points) {
            const star = document.createElement('button');
            star.type = 'button';
            star.className = 'thinking-star-hit';
            star.style.left = `${100 * x / WIDTH}%`;
            star.style.top = `${100 * y / HEIGHT}%`;
            star.style.setProperty('--star-color', color);
            star.title = book.title;
            star.setAttribute('aria-label', `${book.title}, ${book.author}`);
            star.addEventListener('click', () => {
                buttons.forEach(button => button.setAttribute('aria-pressed', String(button === star)));
                onSelect(book);
            });
            buttons.push(star);
            star.setAttribute('aria-pressed', 'false');
            target.appendChild(star);
        }
    }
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
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    const split = Math.ceil(books.length / 2);
    canvas.height = Math.max(1350, 1088 + split * 35);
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
    drawSky(context, layout(books));
    context.restore();
    context.strokeStyle = '#566484';
    context.strokeRect(40, 304, 1000, 680);

    books.forEach((book, index) => {
        const x = index < split ? 54 : 560;
        const y = 1035 + (index % split) * 35;
        context.fillStyle = THEMES[book.theme].color;
        context.beginPath();
        context.arc(x, y - 6, 4 + Math.abs(reactionWeight(book)), 0, Math.PI * 2);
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
