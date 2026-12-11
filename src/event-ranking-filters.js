import { calculatePopularBooks, calculateTopAuthors, isBookDiscussion, normalizeAuthorName, normalizeTitle } from './data/reading-rankings.js';

export function createRankingFilters(db, container, onChange) {
    const popularFilter = container.querySelector('[data-ranking-filter="book"]');
    const authorFilter = container.querySelector('[data-ranking-filter="author"]');
    const popularTitles = new Set(calculatePopularBooks(db).slice(0, 10).map(item => item.normKey));
    const topAuthors = new Set(calculateTopAuthors(db).slice(0, 10).map(item => item.author.toLowerCase()));

    popularFilter.onchange = onChange;
    authorFilter.onchange = onChange;

    return {
        tagsFor(book) {
            const author = normalizeAuthorName(book.author);
            const isBook = isBookDiscussion(book);
            return {
                popular: isBook && popularTitles.has(normalizeTitle(book.title)),
                topAuthor: isBook && topAuthors.has(author.toLowerCase())
            };
        },
        matches({ popular, topAuthor }) {
            return (!popularFilter.checked && !authorFilter.checked) ||
                (popularFilter.checked && popular) ||
                (authorFilter.checked && topAuthor);
        }
    };
}

export function renderRankingBadges({ popular, topAuthor }) {
    if (!popular && !topAuthor) return '';
    return `<div class="event-ranking-badges">
        ${popular ? '<span class="event-ranking-badge">часто обсуждают</span>' : ''}
        ${topAuthor ? '<span class="event-ranking-badge is-top-author">топовый писатель</span>' : ''}
    </div>`;
}
