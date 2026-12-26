import { isCinemaEvent } from '../cinema-event.js';
import { isPastTimedEvent } from '../event-time.js';
import { isSharedReading } from '../shared-reading.js';
import { bookKey } from './book-library.js';
import { isBookDiscussion } from './reading-rankings.js';
import { readingStyleFit, summarizeReadingAxes } from './reading-axes.js';

export const CURRENT_CLUB_BOOK_LIMIT = 15;
const dateInMoscow = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
});

function discussionDate(book, today, now) {
    if (isSharedReading(book)) {
        const end = book.sharedReading?.endsOn;
        return end && end < today ? end : null;
    }

    const [date, embeddedTime] = (book.meetingDate ?? '').trim().split(/\s+/);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        const hasPastStart = isPastTimedEvent({
            ...book, meetingTime: book.meetingTime || embeddedTime, meetingUtcOffset: book.meetingUtcOffset || '+03:00',
        }, now);
        return (hasPastStart ?? date < today) ? date : null;
    }
    if (/^\d{4}-\d{2}$/.test(date)) return date < today.slice(0, 7) ? date : null;
    if (/^\d{4}$/.test(date)) return date < today.slice(0, 4) ? date : null;

    // Undated entries are listed in the club's historical reading archive.
    const year = Number(book.year);
    return year > Number(today.slice(0, 4)) ? null : year > 0 ? String(year) : '';
}

export function clubReadingProfiles(books, axesFor, now = new Date()) {
    const today = dateInMoscow.format(now);
    const clubs = new Map();
    for (const book of books) {
        if (!book.clubId || !book.title || !book.author?.trim() || !isBookDiscussion(book) ||
            isCinemaEvent(book) || book.genreRibbon === 'Спецформат') continue;
        const date = discussionDate(book, today, now);
        if (date === null) continue;
        if (!clubs.has(book.clubId)) clubs.set(book.clubId, new Map());
        const discussed = clubs.get(book.clubId);
        const key = bookKey(book);
        if (!discussed.has(key) || date > discussed.get(key).date) discussed.set(key, { book, date });
    }

    const profiles = new Map();
    for (const [id, discussed] of clubs) {
        const entries = [...discussed.values()].sort((a, b) => b.date.localeCompare(a.date));
        const current = entries.filter(entry => entry.date).slice(0, CURRENT_CLUB_BOOK_LIMIT);
        profiles.set(id, {
            historical: summarizeReadingAxes(entries.map(({ book }) => book), axesFor),
            current: summarizeReadingAxes(current.map(({ book }) => book), axesFor),
        });
    }
    return profiles;
}

export function rankMatchingClubs(db, taste, axesFor, now) {
    if (!taste.axes) return [];
    return rankClubProfiles(db.clubs, taste, clubReadingProfiles(db.books, axesFor, now));
}

export function rankClubProfiles(clubs, taste, profiles, limit = 3) {
    if (!taste.axes) return [];
    return clubs.flatMap(club => {
        if (club.tickerOnly) return [];
        const profile = profiles.get(club.id);
        if (!profile?.historical.axes) return [];
        const currentFit = readingStyleFit(taste, profile.current);
        const historicalFit = readingStyleFit(taste, profile.historical);
        return [{ club, profile, currentFit, historicalFit, fit: currentFit ?? historicalFit }];
    }).sort((a, b) => b.fit - a.fit ||
        (b.currentFit === null ? b.profile.historical.count : b.profile.current.count) -
        (a.currentFit === null ? a.profile.historical.count : a.profile.current.count)).slice(0, limit);
}
