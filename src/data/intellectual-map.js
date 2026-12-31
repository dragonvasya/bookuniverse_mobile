import { bookKey, refreshCatalogTags } from './book-library.js';
import { BOOK_ANNOTATIONS } from './book-library-seed.js';
import { bookThemeScores, cleanTags, rankedThemes, THEMES } from './book-themes.js';

export { THEMES };
export const MIN_BOOKS = 1;
export const REACTIONS = {
    read: { label: 'Читал', icon: '📖', weight: 1 },
    liked: { label: 'Понравилась', icon: '👍', weight: 2 },
    discussRead: { label: 'Хочу обсудить (читал)', icon: '💬', weight: 4, readingStatus: 'read' },
    discussWant: { label: 'Хочу прочитать и обсудить', icon: '📚', weight: 0, readingStatus: 'want' },
    changed: { label: 'Изменила меня', icon: '✨', weight: 5 },
};
export const LEGACY_DISCUSSION = 'discuss';
export const reactionDetails = reaction => reaction === LEGACY_DISCUSSION
    ? { label: 'Хочу обсудить — уточнить статус чтения', icon: '💬', weight: 0 }
    : REACTIONS[reaction];
export const needsReaction = book => !book.reaction || book.reaction === LEGACY_DISCUSSION;
const LEGACY_REACTIONS = { ok: 'read', favorite: 'liked' };
const LEGACY_IMPACTS = { 1: 'read', 2: 'liked', 3: 'changed' };
export const reactionWeight = book => book.editorialScore ?? REACTIONS[book.reaction]?.weight ?? 0;
export const ratedBooks = books => books.filter(book => book.theme && reactionWeight(book));

// Apply shelf defaults only to the calculation. Never sync them as personal reactions.
export function mapReadingQueue(entries, shelf, library) {
    const books = new Map(entries.map(book => [bookKey(book), book]));
    for (const item of Object.values(shelf)) {
        if (item?.status !== 'read' || !item.title) continue;
        const key = bookKey(item);
        const saved = books.get(key);
        if (saved?.reaction) continue;
        const tags = Object.keys(saved?.tags ?? {}).length ? saved.tags : library.lookup(item)?.tags ?? {};
        const theme = rankedThemes(bookThemeScores(tags))[0]?.[0] || saved?.theme || '';
        books.set(key, {
            ...(saved ?? { ...item, author: item.author ?? '', note: '' }),
            tags, theme, reaction: 'read',
        });
    }
    return [...books.values()];
}

const LEGACY_THEMES = {
    Взросление: 'Психология', 'Психология и взросление': 'Психология',
    'История и цивилизации': 'История', Цивилизации: 'История',
    'Бизнес и экономика': 'Бизнес', 'ИИ и технологии': 'Технологии',
    self: 'Смысл жизни', people: 'Отношения', work: 'Самореализация',
    society: 'Общество', ideas: 'Наука', art: 'Творчество', 'Творчество и дизайн': 'Творчество',
};

const EXAMPLE_TITLES = [
    'Маленький принц', 'Анна Каренина', 'Искусство любить', 'Солярис', 'Задача трёх тел',
    'Братья Карамазовы', 'Преступление и наказание', 'Стоунер', 'Мартин Иден',
];

const EXAMPLE_REACTIONS = Object.keys(REACTIONS).filter(key => REACTIONS[key].weight > 0);
export const exampleBooks = EXAMPLE_TITLES.map((title, index) => {
    const [, author, tags] = BOOK_ANNOTATIONS.find(([name]) => name === title);
    return { title, author, tags, theme: rankedThemes(bookThemeScores(tags))[0][0], reaction: EXAMPLE_REACTIONS[index % EXAMPLE_REACTIONS.length] };
});

const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

function cleanReaction(book) {
    if (!Object.hasOwn(book, 'reaction')) {
        return Object.hasOwn(LEGACY_IMPACTS, book.impact) ? LEGACY_IMPACTS[book.impact] : '';
    }
    // Older discussion reactions did not record whether the book had been read.
    if (book.reaction === LEGACY_DISCUSSION || Object.hasOwn(REACTIONS, book.reaction)) return book.reaction;
    return Object.hasOwn(LEGACY_REACTIONS, book.reaction) ? LEGACY_REACTIONS[book.reaction] : '';
}

function cleanBooks(books) {
    const unique = new Map();
    for (const item of Array.isArray(books) ? books : []) {
        if (!item || typeof item !== 'object') continue;
        const title = text(item.title, 120);
        const author = text(item.author, 90);
        const tags = refreshCatalogTags({ title, author }, cleanTags(item.tags));
        const legacyTheme = Object.hasOwn(LEGACY_THEMES, item.theme) ? LEGACY_THEMES[item.theme] : '';
        const savedTheme = Object.hasOwn(THEMES, item.theme) ? item.theme : legacyTheme;
        const book = {
            title, author,
            tags,
            theme: rankedThemes(bookThemeScores(tags))[0]?.[0] ?? (Object.keys(tags).length ? '' : savedTheme),
            reaction: cleanReaction(item),
            note: text(item.note, 220),
            showBook: item.showBook === true,
            showNote: item.showNote === true,
        };
        if (book.title) unique.set(bookKey(book), book);
    }
    return [...unique.values()];
}

function cleanPerson(person) {
    return {
        name: text(person?.name, 90),
        role: text(person?.role, 90),
        company: text(person?.company, 90),
    };
}

export function cleanDraft(source = {}) {
    return {
        books: cleanBooks(source?.books),
        person: cleanPerson(source?.person),
        publicAllowed: source?.publicAllowed === true,
        showPerson: source?.showPerson === true,
        researchAllowed: source?.researchAllowed === true,
        finishedAt: text(source?.finishedAt, 30),
        changedAt: text(source?.changedAt, 30),
        referred: source?.referred === true,
        linkCreated: source?.linkCreated === true,
        clubStepDone: source?.clubStepDone === true || Boolean(source?.finishedAt),
    };
}

export function makePublicShelf(draft) {
    if (!draft.publicAllowed) return null;
    const books = ratedBooks(draft.books).filter(book => book.showBook).map(({ title, author, tags, theme, reaction, note, showNote }) =>
        ({ title, author, tags, theme, reaction, ...(showNote && note ? { note } : {}) }));
    if (!books.length) return null;
    return { books, person: draft.showPerson ? cleanPerson(draft.person) : {} };
}

function bytesToToken(bytes) {
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 4096) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 4096));
    }
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function encodeShelf(shelf) {
    const bytes = new TextEncoder().encode(JSON.stringify(shelf));
    if (typeof CompressionStream === 'function') {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
        return 'z' + bytesToToken(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
    return 'j' + bytesToToken(bytes);
}

export async function decodeShelf(token) {
    if (!/^[jz][a-zA-Z0-9_-]{2,128000}$/.test(token)) return null;
    try {
        let bytes = Uint8Array.from(atob(token.slice(1).replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0));
        if (token[0] === 'z') {
            const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
            const decoder = new TextDecoder();
            let decoded = '';
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                decoded += decoder.decode(value, { stream: true });
                if (decoded.length > 96000) {
                    await reader.cancel();
                    return null;
                }
            }
            bytes = new TextEncoder().encode(decoded + decoder.decode());
        }
        const source = JSON.parse(new TextDecoder().decode(bytes));
        const books = cleanBooks(source?.books).filter(book => book.theme);
        return books.length ? { books, person: cleanPerson(source?.person) } : null;
    } catch {
        return null;
    }
}

function scoresForBook(book) {
    return Object.keys(book.tags).length ? bookThemeScores(book.tags) : book.theme ? { [book.theme]: 1 } : {};
}

export function mapThemeScores(books) {
    const scores = {};
    for (const book of ratedBooks(books)) {
        for (const [theme, score] of Object.entries(scoresForBook(book))) {
            scores[theme] = (scores[theme] ?? 0) + score * reactionWeight(book);
        }
    }
    return scores;
}

export function themeGroups(books) {
    const groups = new Map();
    for (const book of ratedBooks(books)) {
        const key = bookKey(book);
        const weight = reactionWeight(book);
        for (const [theme, bookShare] of Object.entries(scoresForBook(book))) {
            if (bookShare <= 0) continue;
            if (!groups.has(theme)) {
                groups.set(theme, { id: theme, score: 0, books: [], ...THEMES[theme] });
            }
            const group = groups.get(theme);
            const contribution = bookShare * weight;
            group.score += contribution;
            group.books.push({ book, key, contribution, bookShare });
        }
    }
    const total = [...groups.values()].reduce((sum, group) => sum + group.score, 0);
    return [...groups.values()].sort((a, b) => b.score - a.score).map(group => ({
        ...group,
        share: group.score / total,
        books: group.books.sort((a, b) => b.contribution - a.contribution).map(entry => {
            const themeShare = entry.contribution / group.score;
            return {
                ...entry,
                themeShare,
                visible: entry.bookShare >= .15 || themeShare >= .10,
            };
        }),
    }));
}

export function constellationGroups(books) {
    const groups = themeGroups(books);
    const visible = groups.filter(group => group.share + Number.EPSILON >= .05);
    // With more than 20 themes, even the largest share can be below 5%.
    if (!visible.length) visible.push(...groups);
    const shown = new Set(visible.flatMap(group => group.books.filter(b => b.visible).map(b => b.key)));
    // Stories need a clickable star even when every contribution is below the display threshold.
    for (const book of books) {
        if ((!book.planned && !book.story) || shown.has(bookKey(book))) continue;
        if (book.story) {
            const strongest = visible.map(group => group.books.find(entry => entry.book === book))
                .filter(Boolean).sort((a, b) => b.contribution - a.contribution)[0];
            if (strongest) {
                strongest.visible = true;
                continue;
            }
        }
        const group = groups.find(group => group.name === book.theme);
        const entry = group?.books.find(entry => entry.book === book);
        if (!entry) continue;
        entry.visible = true;
        if (!visible.includes(group)) {
            visible.push(group);
        }
    }
    return visible;
}

export function profileDescription(books) {
    const [[first] = [], [second] = []] = rankedThemes(mapThemeScores(books));
    if (!first) return 'Реакции помогут определить, какие темы вас притягивают.';
    const anchor = books.reduce((best, book) =>
        (scoresForBook(book)[first] ?? 0) * reactionWeight(book) > (scoresForBook(best)[first] ?? 0) * reactionWeight(best) ? book : best);
    const focus = second ? 'На карте сильнее всего выражены «' + first + '» и «' + second + '».' :
        'Ведущая тема карты — «' + first + '».';
    return focus + ' Среди ключевых книг — «' + anchor.title + '».';
}

export function recommendationPool(library, excluded) {
    const used = new Set(excluded.map(bookKey));
    return library.filter(book => !used.has(bookKey(book))).flatMap(book => {
        const scores = bookThemeScores(book.tags);
        const [primary] = rankedThemes(scores);
        if (!primary) return [];
        const norm = Math.hypot(...Object.values(scores));
        const vector = Object.entries(scores).map(([theme, score]) => [theme, score / norm]);
        return [{ book: { ...book, theme: primary[0] }, vector }];
    });
}

export function nextReads(projected, pool) {
    const profile = mapThemeScores(projected);
    const latest = projected[projected.length - 1];
    const focus = latest?.planned ? scoresForBook(latest) : null;
    const similarity = (vector, scores) => vector.reduce((sum, [theme, weight]) => sum + weight * (scores[theme] ?? 0), 0);
    const ranked = pool.map(({ book, vector }) => ({
        ...book, similarity: similarity(vector, profile), affinity: focus ? similarity(vector, focus) : 0,
    })).filter(book => book.similarity > 0).sort((a, b) => b.similarity - a.similarity);
    if (!focus) return ranked.slice(0, 3);
    const related = ranked.slice(2).sort((a, b) => b.affinity - a.affinity)[0];
    if (!related?.affinity) return ranked.slice(0, 3);
    return [...ranked.slice(0, 2), { ...related, follows: latest.title }];
}

export function recommendBooks(books, library) {
    return nextReads(books, recommendationPool(library, books));
}
