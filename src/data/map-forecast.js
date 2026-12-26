import { bookKey } from './book-library.js';
import { bookThemeScores, rankedThemes } from './book-themes.js';
import { mapThemeScores, profileDescription, ratedBooks, reactionWeight } from './intellectual-map.js';
import { readingMotivations } from './reading-motivations.js';
import { summarizeReadingAxes } from './reading-axes.js';
import { readingQueue } from './reading-order.js';

// Keep the existing book objects, including any manually chosen or pending topics.
// A membership change needs a full render to rebuild the slider and recommendation pool.
export function reorderForecast(plans, next) {
    if (plans.length !== next.length) return false;
    const existing = new Map(plans.map(book => [bookKey(book), book]));
    const ordered = next.map(book => existing.get(bookKey(book)));
    if (ordered.some(book => !book)) return false;
    plans.splice(0, plans.length, ...ordered);
    return true;
}

export function readingSnapshot(books, added, axesFor) {
    const current = ratedBooks(books);
    const projected = current.concat(ratedBooks(added));
    const themes = mapThemeScores(projected);
    const motivations = readingMotivations(themes);
    const taste = summarizeReadingAxes(books.concat(added), axesFor, reactionWeight);
    let description = profileDescription(projected);
    if (projected.length > current.length) {
        const before = mapThemeScores(current);
        const total = scores => Object.values(scores).reduce((sum, score) => sum + score, 0) || 1;
        const base = total(before);
        const future = total(themes);
        const [gain] = Object.entries(themes).map(([name, score]) =>
            [name, score / future - (before[name] ?? 0) / base]).sort((a, b) => b[1] - a[1]);
        if (gain?.[1] > 1e-8) description += ` Больше всего вырастет доля темы «${gain[0]}».`;
    }
    const stepBook = added[added.length - 1];
    return { projected, taste, motivations, description, forecast: added.length > 0, stepBook };
}

// These copies only live in the preview. Never enqueue them for shelf or map sync.
export function plannedBooks(books, shelf, library, order) {
    const existing = new Map(books.map(book => [bookKey(book), book]));
    const seen = new Set([...books.filter(reactionWeight), ...Object.values(shelf).filter(b => b?.status === 'read')].map(bookKey));
    const plans = [];
    // The profile's shelf determines membership and order. Map entries only supply annotations.
    for (const [, item] of readingQueue(shelf, order)) {
        const key = bookKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        const saved = existing.get(key);
        const tags = Object.keys(saved?.tags ?? {}).length ? saved.tags : library.lookup(item)?.tags ?? {};
        const theme = rankedThemes(bookThemeScores(tags))[0]?.[0] ?? saved?.theme ?? '';
        plans.push({ title: item.title, author: item.author ?? '', tags, theme, reaction: 'read', planned: true });
    }
    return plans;
}
