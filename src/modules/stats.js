/**
 * stats.js — Вкладка «Статистика».
 * Топ авторов (в скольких клубах) + топ книг (в скольких клубах).
 */

import { getDB } from '@db';
import { openBookStatusPicker, getBookStatus } from './profile.js';
import { makeGoogleCalendarUrl } from './events.js';

const MONTHS_RU = ['января','февраля','марта','апреля','мая','июня',
                   'июля','августа','сентября','октября','ноября','декабря'];

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

// ── Helpers ──────────────────────────────────────────────────────────

export function pluralize(count, forms) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return forms[2];
    if (n1 > 1 && n1 < 5) return forms[1];
    if (n1 === 1) return forms[0];
    return forms[2];
}

function parseDate(dateStr) {
    if (!dateStr) return null;
    const clean = dateStr.trim().split(' ')[0];
    const parts = clean.split('-').map(Number);
    if (parts.length < 2 || isNaN(parts[0])) return null;
    return new Date(parts[0], parts[1] - 1, parts[2] || 1);
}

function isPast(dateStr) {
    const d = parseDate(dateStr);
    if (!d) return false;
    const hasDay = dateStr.trim().split(' ')[0].split('-').length >= 3;
    if (!hasDay) {
        const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
        return lastDay < TODAY;
    }
    return d < TODAY;
}

function formatDateFull(dateStr, timeStr) {
    const d = parseDate(dateStr);
    if (!d) return dateStr || '';
    const parts = dateStr.trim().split(' ')[0].split('-');
    let s = '';
    if (parts.length >= 3) s = `${d.getDate()} `;
    s += MONTHS_RU[d.getMonth()];
    if (d.getFullYear() !== TODAY.getFullYear()) {
        s += ` ${d.getFullYear()}`;
    }
    if (timeStr) s += `, ${timeStr}`;
    return s;
}

export function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function normalizeTitle(title) {
    if (!title) return '';
    let norm = title.trim().toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/["""''«»\u2018\u2019\u201c\u201d\u00ab\u00bb]/g, '')
        .replace(/\s+\./g, '.')
        .replace(/\s+/g, ' ').trim();
    if (norm === 'скажи жизни да' || norm === 'скажи жизни да!' || norm === 'сказать жизни да' || norm === 'сказать жизни да!') {
        norm = 'сказать жизни да!';
    }
    return norm;
}

const AUTHOR_CANONICAL = {
    'стругацкие': 'Аркадий и Борис Стругацкие',
    'а. и б. стругацкие': 'Аркадий и Борис Стругацкие',
    'братья стругацкие': 'Аркадий и Борис Стругацкие',
    'аркадий и борис стругацкие': 'Аркадий и Борис Стругацкие',
    'достоевский': 'Ф.М. Достоевский',
    'фёдор достоевский': 'Ф.М. Достоевский',
    'федор достоевский': 'Ф.М. Достоевский',
    'ф.м. достоевский': 'Ф.М. Достоевский',
    'булгаков': 'Михаил Булгаков',
    'михаил булгаков': 'Михаил Булгаков',
    'франкл': 'Виктор Франкл',
    'виктор франкл': 'Виктор Франкл',
    'ремарк': 'Эрих Мария Ремарк',
    'эрих мария ремарк': 'Эрих Мария Ремарк',
    'набоков': 'Владимир Набоков',
    'в.в. набоков': 'Владимир Набоков',
    'в. в. набоков': 'Владимир Набоков',
    'владимир набоков': 'Владимир Набоков',
    'драйзер': 'Теодор Драйзер',
    'теодор драйзер': 'Теодор Драйзер',
    'кундера': 'Милан Кундера',
    'м. кундера': 'Милан Кундера',
    'милан кундера': 'Милан Кундера',
    'шекспир': 'Уильям Шекспир',
    'у. шекспир': 'Уильям Шекспир',
    'уильям шекспир': 'Уильям Шекспир',
    'маркес': 'Габриэль Гарсиа Маркес',
    'габриэль гарсиа маркес': 'Габриэль Гарсиа Маркес',
    'гессе': 'Герман Гессе',
    'г. гессе': 'Герман Гессе',
    'герман гессе': 'Герман Гессе',
    'довлатов': 'Сергей Довлатов',
    'сергей довлатов': 'Сергей Довлатов',
    'исигуро': 'Кадзуо Исигуро',
    'кадзуо исигуро': 'Кадзуо Исигуро',
    'поляринов': 'Алексей Поляринов',
    'алексей поляринов': 'Алексей Поляринов',
    'пастернак': 'Борис Пастернак',
    'борис пастернак': 'Борис Пастернак',
    'гончаров': 'Иван Гончаров',
    'иван гончаров': 'Иван Гончаров',
    'айтматов': 'Чингиз Айтматов',
    'чингиз айтматов': 'Чингиз Айтматов',
    'брэдбери': 'Рэй Брэдбери',
    'рэй брэдбери': 'Рэй Брэдбери',
    'соколов': 'Саша Соколов',
    'саша соколов': 'Саша Соколов',
    'чехов': 'А.П. Чехов',
    'антон чехов': 'А.П. Чехов',
    'а.п. чехов': 'А.П. Чехов',
    'кафка': 'Франц Кафка',
    'франц кафка': 'Франц Кафка',
    'фолкнер': 'Уильям Фолкнер',
    'уильям фолкнер': 'Уильям Фолкнер',
    'фромм': 'Эрих Фромм',
    'эрих фромм': 'Эрих Фромм',
    'лермонтов': 'М.Ю. Лермонтов',
    'м.ю. лермонтов': 'М.Ю. Лермонтов',
    'толстой': 'Л.Н. Толстой',
    'лев толстой': 'Л.Н. Толстой',
    'лёв толстой': 'Л.Н. Толстой',
    'л.н. толстой': 'Л.Н. Толстой',
    'л. н. толстой': 'Л.Н. Толстой',
    'лев николаевич толстой': 'Л.Н. Толстой',
};

function normalizeAuthorName(author) {
    if (!author) return '';
    const key = author.trim().toLowerCase();
    return AUTHOR_CANONICAL[key] || author.trim();
}

function calculateOverlaps(db, sortBy) {
    const byClubs = sortBy === 'clubs';
    const authorMap = {};
    db.books.forEach(book => {
        const rawAuthor = book.author ? book.author.trim() : '';
        if (!rawAuthor) return;
        const author = normalizeAuthorName(rawAuthor);
        const club = db.clubs.find(c => c.id === book.clubId);
        if (!club) return;
        if (!authorMap[author]) authorMap[author] = { clubs: new Set(), books: new Set() };
        authorMap[author].clubs.add(club);
        const norm = normalizeTitle(book.title);
        if (norm) authorMap[author].books.add(norm);
    });

    const result = [];
    for (const author in authorMap) {
        const { clubs, books } = authorMap[author];
        if (byClubs ? clubs.size > 1 : books.size > 1) {
            result.push({ author, totalClubs: clubs.size, totalBooks: books.size, clubs: Array.from(clubs) });
        }
    }
    const primary = byClubs ? 'totalClubs' : 'totalBooks';
    const secondary = byClubs ? 'totalBooks' : 'totalClubs';
    return result.sort((a, b) => b[primary] - a[primary] || b[secondary] - a[secondary]);
}

function calculatePopularBooks(db) {
    const titleMap = {};
    db.books.forEach(book => {
        if (!book.title) return;
        const club = db.clubs.find(c => c.id === book.clubId);
        if (!club) return;
        const norm = normalizeTitle(book.title);
        if (!norm) return;
        if (!titleMap[norm]) {
            titleMap[norm] = {
                title: book.title.trim(),
                years: new Set(),
                clubs: [],
                discussions: [],
                coverUrl: book.coverUrl && !book.coverUrl.startsWith('data:image/svg') ? book.coverUrl : '',
                author: book.author || '',
                normKey: norm
            };
        } else {
            if (!titleMap[norm].coverUrl && book.coverUrl && !book.coverUrl.startsWith('data:image/svg')) {
                titleMap[norm].coverUrl = book.coverUrl;
            }
            if (book.title && book.title.includes('ё') && !titleMap[norm].title.includes('ё')) {
                titleMap[norm].title = book.title.trim();
            }
            if (!titleMap[norm].author && book.author) {
                titleMap[norm].author = book.author;
            }
        }
        if (book.year) titleMap[norm].years.add(book.year);
        const city = db.cities.find(c => c.id === club.cityId);
        if (!titleMap[norm].clubs.find(e => e.club.id === club.id)) {
            titleMap[norm].clubs.push({ club, city });
        }
        titleMap[norm].discussions.push({
            book,
            club,
            city,
            isUpcoming: !!book.meetingDate && !isPast(book.meetingDate),
            meetingDate: book.meetingDate,
            meetingTime: book.meetingTime,
            location: book.location,
            registerUrl: book.registerUrl,
            year: book.year
        });
    });

    return Object.values(titleMap)
        .filter(item => item.clubs.length >= 2)
        .map(item => {
            const upcoming = item.discussions
                .filter(d => d.isUpcoming)
                .sort((a, b) => (a.meetingDate > b.meetingDate ? 1 : -1));
            return {
                ...item,
                year: [...item.years].sort().join('–'),
                upcoming
            };
        })
        .sort((a, b) => b.clubs.length - a.clubs.length);
}

// ── Author Books Data & Modal ─────────────────────────────────────────

function getAuthorBooksData(db, authorName) {
    const canonicalName = normalizeAuthorName(authorName);
    const authorNorm = canonicalName.trim().toLowerCase();
    const matching = db.books.filter(b => normalizeAuthorName(b.author || '').trim().toLowerCase() === authorNorm);

    const titleMap = new Map();

    matching.forEach(b => {
        const club = db.clubs.find(c => c.id === b.clubId);
        const city = club ? db.cities.find(c => c.id === club.cityId) : null;
        const normTitle = normalizeTitle(b.title);
        if (!normTitle) return;

        if (!titleMap.has(normTitle)) {
            titleMap.set(normTitle, {
                title: (b.title || '').trim(),
                coverUrl: b.coverUrl && !b.coverUrl.startsWith('data:image/svg') ? b.coverUrl : null,
                discussions: []
            });
        }
        const entry = titleMap.get(normTitle);
        // Prefer coverUrl and title containing 'ё' if present
        if (b.title && b.title.includes('ё') && !entry.title.includes('ё')) {
            entry.title = b.title.trim();
        }
        if (!entry.coverUrl && b.coverUrl && !b.coverUrl.startsWith('data:image/svg')) {
            entry.coverUrl = b.coverUrl;
        }
        entry.discussions.push({
            book: b,
            club,
            city,
            isUpcoming: !!b.meetingDate && !isPast(b.meetingDate),
            meetingDate: b.meetingDate,
            meetingTime: b.meetingTime,
            location: b.location,
            registerUrl: b.registerUrl,
            year: b.year
        });
    });

    const books = Array.from(titleMap.values()).map(item => {
        const upcoming = item.discussions
            .filter(d => d.isUpcoming)
            .sort((a, b) => (a.meetingDate > b.meetingDate ? 1 : -1));
        return {
            title: item.title,
            coverUrl: item.coverUrl,
            discussions: item.discussions,
            upcomingDiscussions: upcoming
        };
    });

    // Sort books: upcoming first, then by discussions count
    books.sort((a, b) => {
        if (a.upcomingDiscussions.length > 0 && b.upcomingDiscussions.length === 0) return -1;
        if (a.upcomingDiscussions.length === 0 && b.upcomingDiscussions.length > 0) return 1;
        return b.discussions.length - a.discussions.length;
    });

    const clubsSet = new Set();
    matching.forEach(b => {
        const club = db.clubs.find(c => c.id === b.clubId);
        if (club) clubsSet.add(club);
    });

    return {
        author: authorName,
        books,
        totalBooks: books.length,
        totalClubs: clubsSet.size,
        clubs: Array.from(clubsSet)
    };
}

let currentModalEl = null;

function closeModal() {
    if (!currentModalEl) return;
    currentModalEl.classList.remove('open');
    setTimeout(() => {
        if (currentModalEl && currentModalEl.parentNode) {
            currentModalEl.parentNode.removeChild(currentModalEl);
        }
        currentModalEl = null;
        document.body.style.overflow = '';
    }, 280);
}

function openAuthorModal(db, authorName) {
    closeModal();

    const data = getAuthorBooksData(db, authorName);
    const bookWord = pluralize(data.totalBooks, ['книга', 'книги', 'книг']);
    const clubWord = pluralize(data.totalClubs, ['клуб', 'клуба', 'клубов']);

    const backdrop = document.createElement('div');
    backdrop.className = 'm-author-modal-backdrop';
    currentModalEl = backdrop;

    const cardsHtml = data.books.map(book => {
        const hasUpcoming = book.upcomingDiscussions.length > 0;
        const coverHtml = book.coverUrl
            ? `<img src="${book.coverUrl}" alt="${escapeHtml(book.title)}" class="m-author-book-cover" referrerpolicy="no-referrer" onerror="this.parentElement.innerHTML='<div class=\\'m-author-book-fallback\\'>📖</div>'" />`
            : `<div class="m-author-book-fallback">📖</div>`;

        // Unique clubs for this book
        const uniqueClubsMap = new Map();
        book.discussions.forEach(d => {
            if (d.club && !uniqueClubsMap.has(d.club.id)) {
                uniqueClubsMap.set(d.club.id, { club: d.club, city: d.city });
            }
        });
        const chipsHtml = Array.from(uniqueClubsMap.values()).map(({ club, city }) => {
            const color = club.color || 'var(--accent)';
            const cityText = city && city.name !== 'Онлайн' ? ` · ${escapeHtml(city.name)}` : '';
            return `<span class="m-author-club-chip" style="border-color:${color}44; color:${color}">
                <span class="chip-dot" style="background:${color}"></span>
                ${escapeHtml(club.name)}${cityText}
            </span>`;
        }).join('');

        // Upcoming discussions
        let upcomingHtml = '';
        if (hasUpcoming) {
            upcomingHtml = book.upcomingDiscussions.map(u => {
                const dateText = formatDateFull(u.meetingDate, u.meetingTime);
                const clubName = u.club ? u.club.name : '';
                const cityName = u.city ? u.city.name : '';
                return `
                <div class="m-author-upcoming-box">
                    <div class="m-author-upcoming-header">
                        <i class="ph ph-sparkle"></i> Ближайшее обсуждение
                    </div>
                    <div class="m-author-upcoming-date">
                        <i class="ph ph-calendar-check"></i> ${escapeHtml(dateText)}
                    </div>
                    <div class="m-author-upcoming-meta">
                        <div class="m-author-upcoming-meta-item">
                            <i class="ph ph-planet"></i> ${escapeHtml(clubName)}${cityName ? ` (${escapeHtml(cityName)})` : ''}
                        </div>
                        ${u.location ? `<div class="m-author-upcoming-meta-item"><i class="ph ph-map-pin"></i> ${escapeHtml(u.location)}</div>` : ''}
                    </div>
                    ${u.registerUrl ? `<a href="${u.registerUrl}" target="_blank" rel="noopener noreferrer" class="m-author-upcoming-reg"><i class="ph ph-ticket"></i> Записаться на встречу</a>` : ''}
                </div>`;
            }).join('');
        }

        const status = getBookStatus({ title: book.title, author: data.author });
        const markIcon = status === 'read' ? 'ph-fill ph-check-circle' : (status === 'want' ? 'ph-fill ph-bookmark-simple' : 'ph ph-bookmark-simple');
        const markTitle = status === 'read' ? 'Прочитано' : (status === 'want' ? 'В планах' : 'Отметить книгу');

        return `
        <div class="m-author-book-card ${hasUpcoming ? 'has-upcoming' : ''}">
            <div class="m-author-book-cover-wrap">
                ${coverHtml}
            </div>
            <div class="m-author-book-info">
                <div class="m-author-book-header-row">
                    <div class="m-author-book-title">${escapeHtml(book.title)}</div>
                    <button type="button" class="m-author-book-mark-btn ${status ? 'is-' + status : ''}" data-title="${escapeHtml(book.title)}" data-author="${escapeHtml(data.author)}" title="${markTitle}">
                        <i class="${markIcon}"></i>
                    </button>
                </div>
                <div class="m-author-book-clubs-wrap">
                    <div class="m-author-book-clubs-label">Обсуждали в клубах:</div>
                    <div class="m-author-book-clubs-chips">${chipsHtml}</div>
                </div>
                ${upcomingHtml}
            </div>
        </div>`;
    }).join('');

    backdrop.innerHTML = `
    <div class="m-author-modal-sheet">
        <div class="m-author-modal-handle"></div>
        <div class="m-author-modal-header">
            <div class="m-author-modal-header-info">
                <div class="m-author-modal-sub">Книги автора</div>
                <div class="m-author-modal-title">${escapeHtml(data.author)}</div>
                <div class="m-author-modal-meta">${data.totalBooks} ${bookWord} · ${data.totalClubs} ${clubWord}</div>
            </div>
            <button type="button" class="m-author-modal-close" aria-label="Закрыть">
                <i class="ph ph-x"></i>
            </button>
        </div>
        <div class="m-author-modal-body">
            ${cardsHtml || '<div style="text-align:center;color:var(--text3);padding:24px;">Нет данных о книгах</div>'}
        </div>
    </div>`;

    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';

    // Event listeners
    backdrop.querySelector('.m-author-modal-close').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
    });

    backdrop.querySelectorAll('.m-author-book-mark-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const title = btn.dataset.title;
            const author = btn.dataset.author;
            const targetBook = data.books.find(b => b.title === title);
            openBookStatusPicker({
                title,
                author,
                coverUrl: targetBook?.coverUrl || null
            });
        });
    });

    // Animate in
    requestAnimationFrame(() => {
        backdrop.classList.add('open');
    });
}

// Global escape key listener
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
});

// ── Counters ─────────────────────────────────────────────────────────

function calculateCounters(db) {
    const totalBooks = db.books.length;
    const totalClubs = db.clubs.length;
    const totalCities = new Set(db.clubs.map(c => c.cityId)).size;
    const totalAuthors = new Set(db.books.map(b => b.author).filter(Boolean)).size;
    return { totalBooks, totalClubs, totalCities, totalAuthors };
}

// ── Render ────────────────────────────────────────────────────────────

function renderCounters(db) {
    const { totalBooks, totalClubs, totalCities, totalAuthors } = calculateCounters(db);
    return `
    <div class="m-stats-counters">
        <div class="m-stats-counter">
            <div class="m-stats-counter-value">${totalBooks}</div>
            <div class="m-stats-counter-label">книг</div>
        </div>
        <div class="m-stats-counter">
            <div class="m-stats-counter-value">${totalClubs}</div>
            <div class="m-stats-counter-label">клубов</div>
        </div>
        <div class="m-stats-counter">
            <div class="m-stats-counter-value">${totalCities}</div>
            <div class="m-stats-counter-label">${pluralize(totalCities, ['город', 'города', 'городов'])}</div>
        </div>
        <div class="m-stats-counter">
            <div class="m-stats-counter-value">${totalAuthors}</div>
            <div class="m-stats-counter-label">авторов</div>
        </div>
    </div>`;
}

function renderTopAuthors(db, sortBy = 'books') {
    const sorted = calculateOverlaps(db, sortBy);
    let cutoff = 10;
    if (sorted.length > 10) {
        const metric = sortBy === 'clubs' ? 'totalClubs' : 'totalBooks';
        const threshold = sorted[9][metric];
        while (cutoff < sorted.length && sorted[cutoff][metric] === threshold) {
            cutoff++;
        }
    }
    const list = sorted.slice(0, cutoff);
    if (list.length === 0) return '<p>Пока нет авторов для этой подборки.</p>';

    const items = list.map((item, i) => {
        const clubWord = pluralize(item.totalClubs, ['клуб', 'клуба', 'клубов']);
        const bookWord = pluralize(item.totalBooks, ['книга', 'книги', 'книг']);
        return `
        <li class="m-stats-author-item" data-author="${escapeHtml(item.author)}">
            <span class="m-stats-rank">${i + 1}</span>
            <div class="m-stats-author-info">
                <div class="m-stats-author-name">${escapeHtml(item.author)}</div>
                <div class="m-stats-author-meta">
                    <button type="button" class="m-stats-books-link" data-author="${escapeHtml(item.author)}" title="Посмотреть книги автора">
                        <i class="ph ph-books"></i>
                        <span>${item.totalBooks} ${bookWord}</span>
                        <i class="ph ph-arrow-up-right"></i>
                    </button>
                    <span class="m-stats-sep">·</span>
                    <span class="m-stats-clubs-count">${item.totalClubs} ${clubWord}</span>
                </div>
            </div>
        </li>`;
    }).join('');

    return `<ul class="m-stats-author-list">${items}</ul>`;
}

function openBookModal(db, item) {
    closeModal();

    const bookWord = pluralize(item.discussions.length, ['обсуждение', 'обсуждения', 'обсуждений']);
    const clubWord = pluralize(item.clubs.length, ['клуб', 'клуба', 'клубов']);
    const hasUpcoming = item.upcoming && item.upcoming.length > 0;

    const coverHtml = item.coverUrl
        ? `<img src="${item.coverUrl}" alt="${escapeHtml(item.title)}" class="m-author-book-cover" referrerpolicy="no-referrer" onerror="this.parentElement.innerHTML='<div class=\\'m-author-book-fallback\\'>📖</div>'" />`
        : `<div class="m-author-book-fallback">📖</div>`;

    // Chips for clubs that read this book
    const chipsHtml = item.clubs.map(({ club, city }) => {
        const color = club.color || 'var(--accent)';
        const cityText = city && city.name !== 'Онлайн' ? ` · ${escapeHtml(city.name)}` : '';
        return `<span class="m-author-club-chip" style="border-color:${color}44; color:${color}">
            <span class="chip-dot" style="background:${color}"></span>
            ${escapeHtml(club.name)}${cityText}
        </span>`;
    }).join('');

    // Upcoming discussions HTML
    let upcomingHtml = '';
    if (hasUpcoming) {
        upcomingHtml = item.upcoming.map(u => {
            const dateText = formatDateFull(u.meetingDate, u.meetingTime);
            const clubName = u.club ? u.club.name : '';
            const cityName = u.city ? u.city.name : '';
            const calUrl = makeGoogleCalendarUrl(
                { title: item.title, author: item.author, meetingDate: u.meetingDate, meetingTime: u.meetingTime, location: u.location, registerUrl: u.registerUrl },
                u.club || { name: clubName },
                u.city || { name: cityName }
            );

            return `
            <div class="m-author-upcoming-box">
                <div class="m-author-upcoming-header">
                    <i class="ph ph-sparkle"></i> Ближайшее обсуждение
                </div>
                <div class="m-author-upcoming-date">
                    <i class="ph ph-calendar-check"></i> ${escapeHtml(dateText)}
                </div>
                <div class="m-author-upcoming-meta">
                    <div class="m-author-upcoming-meta-item">
                        <i class="ph ph-planet"></i> ${escapeHtml(clubName)}${cityName ? ` (${escapeHtml(cityName)})` : ''}
                    </div>
                    ${u.location ? `<div class="m-author-upcoming-meta-item"><i class="ph ph-map-pin"></i> ${escapeHtml(u.location)}</div>` : ''}
                </div>
                <div class="m-book-modal-actions-row">
                    ${u.registerUrl ? `<a href="${u.registerUrl}" target="_blank" rel="noopener noreferrer" class="m-author-upcoming-reg"><i class="ph ph-ticket"></i> Записаться на встречу</a>` : ''}
                    <a href="${calUrl}" target="_blank" rel="noopener noreferrer" class="m-book-modal-cal-btn" title="Добавить в Google Календарь"><i class="ph ph-calendar-plus"></i> В календарь</a>
                </div>
            </div>`;
        }).join('');
    } else {
        upcomingHtml = `
        <div class="m-book-modal-no-upcoming">
            <i class="ph ph-calendar-x"></i>
            <span>Ближайших анонсированных встреч по этой книге сейчас нет</span>
        </div>`;
    }

    const status = getBookStatus({ title: item.title, author: item.author });
    const markIcon = status === 'read' ? 'ph-fill ph-check-circle' : (status === 'want' ? 'ph-fill ph-bookmark-simple' : 'ph ph-bookmark-simple');
    const markTitle = status === 'read' ? 'Прочитано' : (status === 'want' ? 'В планах' : 'Отметить книгу');

    const backdrop = document.createElement('div');
    backdrop.className = 'm-author-modal-backdrop';
    currentModalEl = backdrop;

    backdrop.innerHTML = `
    <div class="m-author-modal-sheet">
        <div class="m-author-modal-handle"></div>
        <div class="m-author-modal-header">
            <div class="m-author-modal-header-info">
                <div class="m-author-modal-sub">Книга из топа</div>
                <div class="m-author-modal-title">${escapeHtml(item.title)}</div>
                <div class="m-author-modal-meta">${item.author ? `${escapeHtml(item.author)} · ` : ''}${item.clubs.length} ${clubWord} (${item.discussions.length} ${bookWord})</div>
            </div>
            <button type="button" class="m-author-modal-close" aria-label="Закрыть">
                <i class="ph ph-x"></i>
            </button>
        </div>
        <div class="m-author-modal-body">
            <div class="m-author-book-card has-upcoming">
                <div class="m-author-book-cover-wrap">
                    ${coverHtml}
                </div>
                <div class="m-author-book-info">
                    <div class="m-author-book-header-row">
                        <div class="m-author-book-title">${escapeHtml(item.title)}</div>
                        <button type="button" class="m-author-book-mark-btn ${status ? 'is-' + status : ''}" data-title="${escapeHtml(item.title)}" data-author="${escapeHtml(item.author)}" title="${markTitle}">
                            <i class="${markIcon}"></i>
                        </button>
                    </div>
                    ${item.author ? `<div class="m-stats-book-author" style="font-size:12px;">${escapeHtml(item.author)}</div>` : ''}
                    <div class="m-author-book-clubs-wrap" style="margin-top:4px;">
                        <div class="m-author-book-clubs-label">Обсуждали в клубах:</div>
                        <div class="m-author-book-clubs-chips">${chipsHtml}</div>
                    </div>
                    ${upcomingHtml}
                </div>
            </div>
        </div>
    </div>`;

    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';

    backdrop.querySelector('.m-author-modal-close').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
    });

    backdrop.querySelector('.m-author-book-mark-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        openBookStatusPicker({
            title: item.title,
            author: item.author,
            coverUrl: item.coverUrl || null
        });
    });

    requestAnimationFrame(() => {
        backdrop.classList.add('open');
    });
}

function renderTopBooks(db) {
    const sorted = calculatePopularBooks(db);
    let cutoff = 10;
    if (sorted.length > 10) {
        const threshold = sorted[9].clubs.length;
        while (cutoff < sorted.length && sorted[cutoff].clubs.length === threshold) {
            cutoff++;
        }
    }
    const list = sorted.slice(0, cutoff);
    if (list.length === 0) return '';

    const items = list.map((item, i) => {
        const clubWord = pluralize(item.clubs.length, ['клуб', 'клуба', 'клубов']);
        const isSvg = item.coverUrl && item.coverUrl.startsWith('data:image/svg');
        const coverHtml = item.coverUrl && !isSvg
            ? `<img src="${item.coverUrl}" alt="${escapeHtml(item.title)}" class="m-stats-book-cover" referrerpolicy="no-referrer" onerror="this.style.display='none'" />`
            : `<div class="m-stats-book-cover-placeholder"></div>`;

        const hasUpcoming = item.upcoming && item.upcoming.length > 0;
        let eventCalloutHtml = '';
        if (hasUpcoming) {
            const nextEvent = item.upcoming[0];
            const dateText = formatDateFull(nextEvent.meetingDate, nextEvent.meetingTime);
            const clubName = nextEvent.club ? nextEvent.club.name : '';
            eventCalloutHtml = `
            <div class="m-stats-book-event-callout">
                <span class="m-stats-book-event-tag"><i class="ph ph-sparkle"></i> Встреча:</span>
                <span class="m-stats-book-event-date">${escapeHtml(dateText)}</span>
                <span class="m-stats-book-event-club">${escapeHtml(clubName)}</span>
                ${nextEvent.registerUrl ? `<a href="${nextEvent.registerUrl}" target="_blank" rel="noopener noreferrer" class="m-stats-book-event-reg-btn" onclick="event.stopPropagation();">Запись <i class="ph ph-arrow-up-right"></i></a>` : ''}
            </div>`;
        }

        return `
        <li class="m-stats-book-item ${hasUpcoming ? 'has-upcoming' : ''}" data-norm="${escapeHtml(item.normKey)}">
            ${coverHtml}
            <div class="m-stats-book-info">
                <div class="m-stats-book-header">
                    <span class="m-stats-rank">${i + 1}</span>
                    <span class="m-stats-book-title">${escapeHtml(item.title)}</span>
                    ${hasUpcoming ? `<span class="m-stats-book-upcoming-dot" title="Есть запланированная встреча"></span>` : ''}
                </div>
                ${item.author ? `<div class="m-stats-book-author">${escapeHtml(item.author)}</div>` : ''}
                <div class="m-stats-book-clubs">${item.clubs.length} ${clubWord}</div>
                ${eventCalloutHtml}
            </div>
            <i class="ph ph-caret-right m-stats-book-arrow"></i>
        </li>`;
    }).join('');

    return `
    <section class="m-stats-section">
        <h3 class="m-stats-section-title"><i class="ph ph-books"></i> Топ книг</h3>
        <ul class="m-stats-book-list">${items}</ul>
    </section>`;
}

// ── Init ──────────────────────────────────────────────────────────────

export function initStats() {
    const container = document.getElementById('stats-content');
    if (!container) return;

    const db = getDB();

    container.innerHTML =
        renderCounters(db) +
        `<section class="m-stats-section" id="stats-authors">
            <h3 class="m-stats-section-title"><i class="ph ph-trend-up"></i> Топ авторов</h3>
            <div class="m-stats-author-sort" role="group" aria-label="Сортировка авторов">
                <button type="button" data-author-sort="books" aria-pressed="true">По книгам</button>
                <button type="button" data-author-sort="clubs" aria-pressed="false">По клубам</button>
            </div>
            <div id="stats-author-results">${renderTopAuthors(db)}</div>
        </section>` +
        renderTopBooks(db);

    const authors = container.querySelector('#stats-authors');
    const sortButtons = authors.querySelectorAll('[data-author-sort]');
    const authorResults = authors.querySelector('#stats-author-results');
    authors.addEventListener('click', (e) => {
        const sortButton = e.target.closest('[data-author-sort]');
        if (sortButton) {
            sortButtons.forEach(button => button.setAttribute('aria-pressed', String(button === sortButton)));
            authorResults.innerHTML = renderTopAuthors(db, sortButton.dataset.authorSort);
            return;
        }
        const author = e.target.closest('[data-author]')?.dataset.author;
        if (author) openAuthorModal(db, author);
    });

    // Event delegation for book clicks
    const bookList = container.querySelector('.m-stats-book-list');
    if (bookList) {
        const topBooks = calculatePopularBooks(db);
        bookList.addEventListener('click', (e) => {
            if (e.target.closest('a')) return; // Allow registration links to open directly
            const itemEl = e.target.closest('.m-stats-book-item');
            if (!itemEl) return;
            const normKey = itemEl.dataset.norm;
            const bookItem = topBooks.find(b => b.normKey === normKey);
            if (bookItem) {
                openBookModal(db, bookItem);
            }
        });
    }
}
