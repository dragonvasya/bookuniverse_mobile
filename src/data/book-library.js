import { beforeContextReview } from './tag-context.js';
import { annotationUpgrades } from './annotation-upgrades.js';
import { msuSeason, msuArchive } from './db.js';
import { msuReadings } from './msu-reading.js';
import { msuAxes, previousMsuTags } from './msu-revisions.js';
import { originalCatalogueTags, priorCatalogueTags } from './catalogue-revisions.js';
import { keanu } from './keanu.js';
import { lebedev, previousLebedevTags } from './lebedev.js';
import { professionals, previousProfessionalTags } from './professionals.js';
import { normalizeAuthorName, normalizeTitle } from './reading-rankings.js';
import { BOOK_ANNOTATIONS, REVIEWED_BOOK_ANNOTATIONS, previousSeedTags } from './book-library-seed.js';
import { cleanTags } from './book-themes.js';
import { cleanReadingAxes } from './reading-axes.js';
import { CATALOG_READING_AXES } from './catalog-reading-axes.js';
import { REVIEWED_READING_AXES } from './reviewed-reading-axes.js';

const STORAGE_PREFIX = 'bookuniverse_book_annotation_v1:';

const authorAliasKey = (title, author) => JSON.stringify([title, author.replace(/[.\s,]+/gu, '')]);

const authorAliases = new Map(REVIEWED_BOOK_ANNOTATIONS.flatMap(book => {
    const title = normalizeTitle(book.title);
    const author = normalizeTitle(book.author);
    return [book.author, ...book.authorAliases].map(alias => [authorAliasKey(title, normalizeTitle(alias)), author]);
}));

// Use the existing storage keys for corrected author credits, scoped to the exact book.
for (const [title, previous, current] of [
    ['Выбор сильнейших', 'Эгон Зендер', 'Клаудио Фернандес-Араос'],
    ['Путешествие сознания', 'Шри Ауробиндо', 'Сатпрем'],
    ['Из ничего', 'Эрик Рубин', 'Рик Рубин'],
]) {
    authorAliases.set(authorAliasKey(normalizeTitle(title), normalizeTitle(current)), normalizeTitle(previous));
}

export function bookKey({ title, author }) {
    const normalizedTitle = normalizeTitle(title);
    const normalizedAuthor = normalizeTitle(normalizeAuthorName(author));
    const canonicalAuthor = authorAliases.get(authorAliasKey(normalizedTitle, normalizedAuthor)) ?? normalizedAuthor;
    return JSON.stringify([normalizedTitle, canonicalAuthor]);
}

const seed = new Map(BOOK_ANNOTATIONS.map(([title, author, tags]) => {
    const book = { title, author, tags };
    return [bookKey(book), book];
}));

const reviewed = new Map(REVIEWED_BOOK_ANNOTATIONS.map(({ title, author, tags }) => {
    const book = { title, author, tags, reviewed: true };
    return [bookKey(book), book];
}));

// A bookmark can put these books in a personal forecast. Reuse themes only.
const booksWithAxes = [...lebedev.books, ...professionals.flatMap(reader => reader.shelf.books)];
for (const { title, author, tags } of [...keanu.books, ...booksWithAxes]) {
    const key = bookKey({ title, author });
    if (!seed.has(key)) seed.set(key, { title, author, tags });
}

// Older links and saved drafts contain copies of the original tags. Upgrade
// only a full match for the same title and author. Keep personal edits intact.
const previousTags = new Map();
const contextualBooks = new Set([
    'Приключения Гекльберри Финна', 'Пикник на обочине', 'Шантарам',
    'Остров сокровищ', 'Дерсу Узала', 'Капитан Крузенштерн',
    'Граф Монте-Кристо', 'Граф Монте-Кристо. Том 1', 'Властелин колец',
    'Антихрупкость', 'Космополис',
]);
for (const [key, book] of [...seed, ...reviewed]) {
    const old = previousSeedTags.get(book.title) ?? previousProfessionalTags.get(book.title) ?? previousLebedevTags.get(book.title);
    const versions = old ? [old] : [];
    const original = originalCatalogueTags(book);
    if (original) versions.push(original);
    const prior = priorCatalogueTags(book);
    if (prior) versions.push(prior);
    const priorContext = beforeContextReview(book);
    if (priorContext) versions.push(priorContext);
    const baseline = original ?? priorContext ?? book.tags;
    if (book.title === 'Картье') {
        const { эстетика, ...beforeDesign } = baseline;
        versions.push(beforeDesign);
    }
    if (contextualBooks.has(book.title)) {
        const { приключения, путешествие, экспедиция, финансы, ...beforeContext } = baseline;
        versions.push(beforeContext);
    }
    if (versions.length) previousTags.set(key, versions);
}

export function refreshCatalogTags(book, tags) {
    const key = bookKey(book);
    const matched = previousTags.get(key)?.some(old => Object.keys(tags).length === Object.keys(old).length &&
        Object.entries(old).every(([tag, weight]) => tags[tag] === weight));
    return matched ? { ...(reviewed.get(key) ?? seed.get(key) ?? archiveAliases.get(key)).tags } : tags;
}

const axesIndex = entries => new Map(entries.map(([title, author, axes]) => [bookKey({ title, author }), axes]));
const catalogAxes = axesIndex(CATALOG_READING_AXES);
for (const book of booksWithAxes) {
    if (!catalogAxes.has(bookKey(book))) catalogAxes.set(bookKey(book), book.axes);
}
const reviewedAxes = axesIndex(REVIEWED_READING_AXES);
for (const {title,author,id} of msuSeason) {
    const tags = msuReadings[id]?.[1];
    const key = bookKey({title,author});
    if (tags && !seed.has(key) && !reviewed.has(key)) seed.set(key,{title,author,tags});
    if (id === 'b_msu_dragon_2026') catalogAxes.set(key, [4,0,1,1,4]);
}
for (const {previous, title, author, tags, axes} of annotationUpgrades) {
    const key = bookKey({title, author});
    if (reviewed.has(key) || seed.has(key)) continue;
    seed.set(key, {title, author, tags});
    previousTags.set(key, previous);
    catalogAxes.set(key, axes);
}

const archiveAliases = new Map();
// Keep abbreviations from the historical archive usable on personal maps.
for (const book of msuArchive) {
    const {title,author,source}=book;
    const key=bookKey(book);
    const original=bookKey(source);
    const tags=(reviewed.get(key) ?? seed.get(key) ?? reviewed.get(original) ?? seed.get(original))?.tags ?? book.tags;
    const axes=reviewedAxes.get(key) ?? catalogAxes.get(key) ?? reviewedAxes.get(original) ?? catalogAxes.get(original) ?? book.axes;
    if (!seed.has(key) && !reviewed.has(key)) seed.set(key,{title,author,tags});
    if (!catalogAxes.has(key)) catalogAxes.set(key,axes);
    if (key !== original && source.id !== 'b880') {
        if (!seed.has(original) && !reviewed.has(original)) archiveAliases.set(original,{title,author,tags});
        if (!catalogAxes.has(original)) catalogAxes.set(original,axes);
    }
}

for (const book of [...msuSeason, ...msuArchive]) {
    const previous = previousMsuTags[book.id];
    const axes = msuAxes[book.id];
    if (!previous && !axes) continue;
    const keys = new Set([bookKey(book)]);
    if (book.source && book.source.id !== 'b880') keys.add(bookKey(book.source));
    for (const key of keys) {
        if (previous) previousTags.set(key, [...(previousTags.get(key) ?? []), previous]);
        if (axes) reviewedAxes.set(key, axes);
    }
}

export function openBookLibrary(storage) {
    function fromStorage(key) {
        try {
            const item = JSON.parse(storage.getItem(STORAGE_PREFIX + key));
            if (typeof item?.title !== 'string' || typeof item.author !== 'string' || bookKey(item) !== key) return;
            const tags = refreshCatalogTags(item, cleanTags(item.tags));
            const axes = cleanReadingAxes(item.axes);
            if (Object.keys(tags).length || axes) return { title: item.title, author: item.author, tags, axes };
        } catch {}
    }

    return {
        lookup(book) {
            const key = bookKey(book);
            const stored = fromStorage(key);
            return reviewed.get(key) ?? (stored && Object.keys(stored.tags).length ? stored : seed.get(key) ?? archiveAliases.get(key) ?? stored);
        },
        axesFor(book) {
            const key = bookKey(book);
            return reviewedAxes.get(key) ?? catalogAxes.get(key) ?? fromStorage(key)?.axes ?? null;
        },
        list() {
            const books = new Map([...seed, ...reviewed]);
            try {
                for (let i = 0; i < storage.length; i++) {
                    const entry = storage.key(i);
                    if (!entry?.startsWith(STORAGE_PREFIX)) continue;
                    const key = entry.slice(STORAGE_PREFIX.length);
                    if (reviewed.has(key)) continue;
                    const book = fromStorage(key);
                    if (book) books.set(key, book);
                }
            } catch {}
            return [...books.values()];
        },
        save({ title, author, tags, axes }) {
            const key = bookKey({ title, author });
            const stored = fromStorage(key);
            const fallback = reviewed.get(key) ?? seed.get(key);
            const validTags = cleanTags(tags);
            const savedTags = reviewed.get(key)?.tags ??
                (Object.keys(validTags).length ? validTags : stored?.tags ?? fallback?.tags ?? {});
            const savedAxes = cleanReadingAxes(axes) ?? stored?.axes ?? null;
            if (!Object.keys(savedTags).length && !savedAxes) return false;
            const existing = stored ?? fallback;
            const fields = Object.entries(savedTags);
            if (existing && Object.keys(existing.tags).length === fields.length &&
                fields.every(([tag, weight]) => existing.tags[tag] === weight) &&
                JSON.stringify(existing.axes ?? null) === JSON.stringify(savedAxes)) return true;
            try {
                storage.setItem(STORAGE_PREFIX + key, JSON.stringify({ title, author, tags: savedTags, axes: savedAxes }));
                return true;
            } catch {
                return false;
            }
        },
    };
}
