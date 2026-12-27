export const windRadius = scale => 71 + 42 * scale;

export function windLayout(map, anchors) {
    const { groups } = map;
    map.height = 1000;
    const angles = [...anchors.values()]
        .map((a) => a.wind)
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
    const initial = !angles.length;
    groups.forEach((g, i) => {
        const anchor = anchors.get(g.name);
        if (anchor.wind == null) {
            if (initial) anchor.wind = (i * 2 * Math.PI) / groups.length;
            else {
                // New forecast themes bisect the widest gap without moving previous constellations.
                let gap = 0;
                angles.forEach((start, index) => {
                    const end = angles[index + 1] ?? angles[0] + Math.PI * 2;
                    if (end - start > gap) {
                        gap = end - start;
                        anchor.wind = (start + gap / 2) % (Math.PI * 2);
                    }
                });
                angles.push(anchor.wind);
                angles.sort((a, b) => a - b);
            }
        }
        const a = anchor.wind,
            x = Math.sin(a),
            y = -Math.cos(a);
        const cx = 500 + 313 * x,
            cy = 500 + 313 * y;
        const m = Math.max(1, ...g.outline.map((p) => Math.hypot(p.x, p.y) * g.windZoom));
        const k = windRadius(g.scale) / m;
        for (const p of g.points) {
            p.x = cx + (p.x - g.cx) * k;
            p.y = cy + (p.y - g.cy) * k;
        }
        // Fallback links may share an endpoint. Scale each vertex exactly once.
        for (const p of new Set(g.lines.flat())) {
            p.x *= k;
            p.y *= k;
        }
        Object.assign(g, {
            cx,
            cy,
            labelX: Math.max(148, Math.min(852, 500 + x * 455)),
            labelY: 500 + y * 452,
            labelWidth: 254,
            wind: a,
        });
    });
    for (const g of groups) {
        let best = Infinity,
            by = g.labelY;
        for (let j = -95; j <= 95; j += 5) {
            const y = g.labelY + j;
            if (y < 28 || y > 972) continue;
            let score = Math.abs(j);
            for (const h of groups) {
                if (h !== g && Math.abs(h.labelX - g.labelX) < 245 && Math.abs(h.labelY - y) < 48) score += 900;
                for (const p of h.points)
                    if (Math.abs(p.x - g.labelX) < Math.min(135, 18 + g.name.length * 12))
                        score += Math.max(0, 36 + p.size - Math.abs(y - p.y)) * 12;
            }
            if (score < best) {
                best = score;
                by = y;
            }
        }
        g.labelY = by;
    }
    return map;
}
let dust;
function milky() {
    // Generate one deterministic dust field, shared across redraws and exports.
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1100;
    const c = cv.getContext('2d');
    let seed = 390;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const grid = Float32Array.from({ length: 65536 }, rnd);
    function cloud(x, y) {
        let i = Math.floor(x),
            j = Math.floor(y);
        x -= i;
        y -= j;
        x = x * x * (3 - 2 * x);
        y = y * y * (3 - 2 * y);
        const k = i + 256 * j;
        return (
            (grid[k & 65535] * (1 - x) + grid[(k + 1) & 65535] * x) * (1 - y) +
            (grid[(k + 256) & 65535] * (1 - x) + grid[(k + 257) & 65535] * x) * y
        );
    }
    // Sample the diffuse nebula at half resolution. Dust stars remain sharp.
    const layer = document.createElement('canvas');
    layer.width = layer.height = 550;
    const img = c.createImageData(550, 550),
        d = img.data;
    for (let y = 0; y < 1100; y += 2)
        for (let x = 0; x < 1100; x += 2) {
            const u = x * 0.8 - y * 0.6,
                v = y * 0.8 + x * 0.6 - 770 + 35 * Math.sin(u / 165);
            let n = 0,
                w = 0.54;
            for (let f = 1 / 130; f < 0.9; f *= 2.08) {
                n += (cloud(x * f, y * f) - 0.5) * w;
                w *= 0.64;
            }
            const t = v + n * 155,
                b = Math.exp((-t * t) / 22000),
                a =
                    b *
                    (0.55 + n) *
                    (0.42 + Math.exp(-((u - 50) ** 2) / 124000)) *
                    (1 - 0.87 * Math.exp(-((t + 15 + 35 * n) ** 2) / 650));
            const p = 2 * (x + y * 550),
                h = cloud(x / 180 + 85, y / 180);
            d[p] = 6 + 110 * a + 8 * b;
            d[p + 1] = 11 + 96 * a + 9 * b;
            d[p + 2] = 28 + (155 - 65 * h) * a + 20 * b;
            d[p + 3] = 255;
        }
    layer.getContext('2d').putImageData(img, 0, 0);
    c.drawImage(layer, 0, 0, 1100, 1100);
    for (let i = 0; i < 48000; i++) {
        const x = rnd() * 1100,
            y = 962.5 - 0.75 * x + (rnd() + rnd() + rnd() - 1.5) * 260 - 42 * Math.sin((x - 538) / 132),
            s = 0.25 + rnd() ** 7 * 1.32;
        c.fillStyle = i % 4 ? '#d8e9ff' : '#ffdeb8';
        c.globalAlpha = 0.13 + rnd() * 0.65;
        c.fillRect(x, y, s, s);
    }
    return cv;
}
export function drawWind(c, groups, camera, highlight) {
    if (!c.canvas?.width) return;
    dust ??= milky();
    c.save();
    c.drawImage(dust, -50 - camera.x * 3, -50 - camera.y * 3);
    c.translate(500, 500);
    function ring(r, alpha) {
        c.strokeStyle = 'rgba(252,222,169,' + alpha + ')';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
    }
    ring(226, 0.4);
    ring(232, 0.22);
    ring(414, 0.18);
    ring(118, 0.33);
    ring(63, 0.6);
    for (let i = 0; i < 180; i++) {
        c.rotate(Math.PI / 90);
        c.fillStyle = '#f8dfaa80';
        c.fillRect(-0.6, -226, 1.2, i % 5 ? 4 : 11);
    }
    const best = Math.max(...groups.map((g) => g.windShare ?? g.share));
    groups.forEach((g) => {
        c.save();
        c.rotate(g.wind);
        const r = 54 + (156 * (g.windShare ?? g.share)) / best;
        c.globalAlpha = highlight && highlight !== g.name ? 0.24 : 1;
        c.strokeStyle = '#f7daa47a';
        c.beginPath();
        c.moveTo(0, -r);
        c.lineTo(0, -255);
        c.stroke();
        for (let side of [-1, 1]) {
            c.beginPath();
            c.moveTo(0, -14);
            c.lineTo(side * 19, -52);
            c.lineTo(0, -r);
            c.closePath();
            c.fillStyle = side === 1 ? '#141932bf' : g.color + 'a6';
            c.fill();
            c.strokeStyle = '#ffe4accc';
            c.lineWidth = 1.3;
            c.stroke();
        }
        c.fillStyle = '#ffe4ae';
        c.beginPath();
        c.arc(0, -r, 3, 0, Math.PI * 2);
        c.fill();
        c.restore();
    });
    c.fillStyle = '#0e172a';
    c.beginPath();
    c.arc(0, 0, 20, 0, Math.PI * 2);
    c.fill();
    ring(20, 0.9);
    ring(14, 0.65);
    c.fillStyle = '#f8da97';
    c.beginPath();
    c.arc(0, 0, 6, 0, Math.PI * 2);
    c.fill();
    c.restore();
}
