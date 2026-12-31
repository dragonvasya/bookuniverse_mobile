const turn = Math.PI * 2;
const top = -Math.PI / 2;
const polar = (angle, radius = 1) => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A path joins two book slots. Circular paths also carry their centre and sweep.
function figure() {
    const slots = [], paths = [];
    function vertex(point) {
        const found = slots.findIndex(other => distance(point, other) < 1e-6);
        if (found >= 0) return found;
        return slots.push(point) - 1;
    }
    function ring(count, radius = 1, start = top) {
        return Array.from({ length: count }, (_, i) => vertex(polar(start + turn * i / count, radius)));
    }
    function join(a, b) { paths.push({ a, b }); }
    function polygon(ids, step = 1) {
        ids.forEach((id, i) => join(id, ids[(i + step) % ids.length]));
    }
    function circle(center, radius, count, start = 0, clip = Infinity) {
        const arc = turn / count;
        const ids = Array.from({ length: count }, (_, i) => {
            const delta = polar(start + i * arc, radius);
            const point = { x: center.x + delta.x, y: center.y + delta.y };
            return Math.hypot(point.x, point.y) <= clip + 1e-6 ? vertex(point) : -1;
        });
        ids.forEach((a, i) => {
            const b = ids[(i + 1) % count];
            if (a >= 0 && b >= 0) paths.push({ a, b, center, radius, start: start + i * arc, arc });
        });
    }
    return { slots, paths, vertex, ring, join, polygon, circle };
}

const origin = { x: 0, y: 0 };
function metatron(g) {
    g.vertex(origin);
    g.ring(6, .5);
    g.ring(6);
    // The thirteen centres of the Fruit of Life, connected pairwise.
    g.slots.forEach((_, b) => {
        for (let a = 0; a < b; a++) g.join(a, b);
    });
}

function flower(g, layers) {
    const radius = 1 / layers;
    g.vertex(origin);
    // Grow a triangular lattice, keeping only arcs inside the outer ring.
    for (let i = 0; i < g.slots.length; i++) g.circle(g.slots[i], radius, 6, 0, 1);
}

function star(count, step, outline = false) {
    return g => {
        const ids = g.ring(count);
        g.polygon(ids, step);
        if (outline) g.polygon(ids);
    };
}

function wheel(count, step = 1) {
    return g => {
        const center = g.vertex(origin);
        const ids = g.ring(count);
        g.polygon(ids, step);
        ids.forEach(id => g.join(center, id));
    };
}

function lotus(count) {
    return g => {
        const tips = g.ring(count);
        const inner = g.ring(count, .46, top + Math.PI / count);
        g.polygon(tips.flatMap((tip, i) => [tip, inner[i]]));
        g.polygon(inner);
    };
}

const figures = {
    'Достижения': ['Куб Метатрона', metatron],
    'Любовь': ['Цветок жизни', g => flower(g, 2)],
    'Семья': ['Семя жизни', g => flower(g, 1)],
    'Отношения': ['Везика писцис', g => {
        for (const x of [-1 / 3, 1 / 3]) g.circle({ x, y: 0 }, 2 / 3, 6);
    }],
    'Дружба': ['Пентаграмма в круге', g => {
        g.circle(origin, 1, 10, top);
        g.polygon(g.ring(5), 2);
    }],
    'Смысл жизни': ['Колесо Дхармы', g => {
        g.circle(origin, 1, 8, top);
        const center = g.vertex(origin);
        g.ring(8).forEach(id => g.join(center, id));
    }],
    'Самореализация': ['Лотос с восемью лепестками', lotus(8)],
    'Власть': ['Двойной квадрат', star(8, 2)],
    'Свобода': ['Семиконечная звезда', star(7, 3)],
    'Вера': ['Гексаграмма', star(6, 2)],
    'Мораль': ['Квадрат с диагоналями', wheel(4)],
    'Общество': ['Правильный шестиугольник', wheel(6)],
    'История': ['Колесо времени', wheel(12)],
    'Будущее': ['Девятиконечная звезда', star(9, 4)],
    'Наука': ['Пятиугольная антипризма', g => {
        const outer = g.ring(5), inner = g.ring(5, .52, top + Math.PI / 5);
        g.polygon(outer);
        g.polygon(inner);
        outer.forEach((id, i) => { g.join(id, inner[i]); g.join(id, inner[(i + 4) % 5]); });
    }],
    'Творчество': ['Лотос с шестью лепестками', lotus(6)],
    'Лидерство': ['Полярная звезда', lotus(4)],
    'Взросление': ['Пентаграмма', star(5, 2, true)],
    'Психология': ['Мандала', wheel(10, 3)],
    'Цивилизации': ['Двенадцатиконечная звезда', star(12, 5, true)],
    'ИИ и технологии': ['Двойное кольцо', g => {
        const outer = g.ring(12), inner = g.ring(12, .56);
        g.polygon(outer);
        g.polygon(inner);
        outer.forEach((id, i) => g.join(id, inner[i]));
    }],
    'Бизнес и экономика': ['Восьмиугольник со спицами', wheel(8)],
    'Образование': ['Десятиконечная звезда', star(10, 3, true)],
};

export const figureName = theme => figures[theme]?.[0];

function randomIndex(seed, length) {
    let hash = 2166136261;
    for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
    return (hash >>> 0) % length;
}

// Fill the original vertices first. Additional books subdivide the existing
// lines and arcs, preserving the silhouette even on very large shelves.
function subdivide(g, parts) {
    for (const path of g.paths) {
        const a = g.slots[path.a], b = g.slots[path.b];
        for (let i = 1; i < parts; i += 2) {
            const t = i / parts;
            const delta = path.center && polar(path.start + t * path.arc, path.radius);
            const point = delta
                ? { x: path.center.x + delta.x, y: path.center.y + delta.y }
                : { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            if (g.slots.every(other => distance(point, other) > .28 / parts)) g.slots.push(point);
        }
    }
}

export function constellationPattern(theme, keys, visibleKeys = keys) {
    const g = figure();
    (figures[theme]?.[1] ?? wheel(6))(g);
    const capacity = g.slots.length;
    const points = new Map();
    let free = [], parts = 2;
    for (const key of new Set(keys)) {
        if (!free.length) {
            const start = points.size;
            while (g.slots.length === start) {
                subdivide(g, parts);
                parts *= 2;
            }
            free = g.slots.slice(start);
        }
        const index = randomIndex(theme + '/' + key, free.length);
        points.set(key, free.splice(index, 1)[0]);
    }
    const used = new Set(visibleKeys.map(key => points.get(key)));
    const paths = g.paths.map(path => ({ ...path, a: g.slots[path.a], b: g.slots[path.b] }))
        .filter(path => used.has(path.a) && used.has(path.b));
    return { points, paths, capacity, vertices: g.slots.slice(0, capacity) };
}
