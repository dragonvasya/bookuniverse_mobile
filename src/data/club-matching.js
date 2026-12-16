const CLUB_THEME_VECTORS = {
    'cl1':  { 'Психология':0.30, 'Самореализация':0.25, 'Смысл жизни':0.20, 'Достижения':0.15, 'Будущее':0.10 },
    'cl8':  { 'Психология':0.30, 'Наука':0.25, 'Общество':0.20, 'Мораль':0.15, 'Вера':0.10 },
    'cl21': { 'История':0.40, 'Общество':0.20, 'Семья':0.20, 'Психология':0.10, 'Любовь':0.10 },
    'cl22': { 'История':0.40, 'Общество':0.25, 'Психология':0.20, 'Любовь':0.15 },
    'cl23': { 'Психология':0.28, 'История':0.18, 'Мораль':0.17, 'Любовь':0.12, 'Смысл жизни':0.10, 'Отношения':0.10, 'Взросление':0.05 },
    'cl15': { 'Психология':0.25, 'Смысл жизни':0.20, 'История':0.20, 'Общество':0.20, 'Взросление':0.15 },
    'cl9':  { 'Любовь':0.30, 'Психология':0.25, 'История':0.20, 'Семья':0.15, 'Мораль':0.10 },
    'cl10': { 'Мораль':0.25, 'Смысл жизни':0.25, 'Психология':0.25, 'Общество':0.15, 'Вера':0.10 },
};

function cosineSim(a, b) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    let dot = 0, magA = 0, magB = 0;
    keys.forEach(k => {
        const va = a[k] || 0, vb = b[k] || 0;
        dot += va * vb; magA += va * va; magB += vb * vb;
    });
    return (magA && magB) ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;
}

export function rankMatchingClubs(db, themes) {
    const scores = Object.entries(themes).filter(([, score]) => score > 0);
    if (!scores.length) return [];
    const themeMax = Math.max(1, ...scores.map(([, score]) => score));
    const userThemes = Object.fromEntries(scores.map(([theme, score]) => [theme, score / themeMax]));
    const bookCounts = new Map();
    for (const book of db.books) bookCounts.set(book.clubId, (bookCounts.get(book.clubId) ?? 0) + 1);

    return db.clubs.filter(club => bookCounts.get(club.id) >= 10).map(club => {
        let clubVec = CLUB_THEME_VECTORS[club.id];
        if (!clubVec) {
            let hash = 0;
            for (let i = 0; i < club.name.length; i++) hash = club.name.charCodeAt(i) + ((hash << 5) - hash);
            const fallback = ['Психология', 'Смысл жизни', 'История', 'Общество', 'Мораль'];
            const ti = Math.abs(hash) % fallback.length;
            clubVec = { [fallback[ti]]: 0.5, [fallback[(ti + 1) % fallback.length]]: 0.3 };
        }
        return { club, similarity: cosineSim(userThemes, clubVec), bookCount: bookCounts.get(club.id) };
    }).sort((a, b) => b.similarity - a.similarity).slice(0, 3);
}
