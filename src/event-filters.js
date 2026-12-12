import { isCinemaEvent } from './cinema-event.js';
import { NONFICTION_GENRE } from './data/db.js';
import { calculatePopularBooks, calculateTopAuthors, isBookDiscussion, normalizeAuthorName, normalizeTitle } from './data/reading-rankings.js';

export function createEventFilters(db, container, onChange) {
    const getFilter = name => container.querySelector(`[data-event-filter="${name}"]`);
    const nonfictionFilter = getFilter('nonfiction');
    const popularFilter = getFilter('book');
    const authorFilter = getFilter('author');
    const cinemaFilter = getFilter('cinema');
    const popularTitles = new Set(calculatePopularBooks(db).slice(0, 10).map(item => item.normKey));
    const topAuthors = new Set(calculateTopAuthors(db).slice(0, 10).map(item => item.author.toLowerCase()));

    for (const filter of [nonfictionFilter, popularFilter, authorFilter, cinemaFilter]) {
        filter.onchange = onChange;
    }

    return {
        tagsFor(book) {
            const author = normalizeAuthorName(book.author);
            const isBook = isBookDiscussion(book);
            return {
                cinema: isCinemaEvent(book),
                nonfiction: book.genreRibbon === NONFICTION_GENRE,
                popular: isBook && popularTitles.has(normalizeTitle(book.title)),
                topAuthor: isBook && topAuthors.has(author.toLowerCase())
            };
        },
        matches({ cinema, nonfiction, popular, topAuthor }) {
            const hasRankingFilter = popularFilter.checked || authorFilter.checked;
            const hasBookFilter = nonfictionFilter.checked || hasRankingFilter;
            if (cinema) return cinemaFilter.checked || !hasBookFilter;
            if (cinemaFilter.checked && !hasBookFilter) return false;

            return nonfiction === nonfictionFilter.checked &&
                (!hasRankingFilter || (popularFilter.checked && popular) || (authorFilter.checked && topAuthor));
        }
    };
}
