/**
 * clubs.js — Вкладка «Клубы».
 * Список клубов → детальная страница клуба (архетип + книги + события).
 * Переиспользует: данные club.archetype из db.js
 */

import { getDB, NONFICTION_GENRE } from '@db';
import { isPastTimedEvent } from '../event-time.js';
import { createCinemaCover, createCinemaTag, formatCinemaTitle, isCinemaEvent } from '../cinema-event.js';
import { createSharedReadingDate, createSharedReadingTag, eventStartDate, isSharedReading, sharedReadingStatus, watchSharedReadings } from '../shared-reading.js';
import { buildClubRecommendations } from '../data/club-recommendations.js';
import { isBookDiscussion } from '../data/reading-rankings.js';
import { reactionDetails } from '../data/intellectual-map.js';
import { clubReadingProfiles } from '../data/club-matching.js';
import { clubReadingAxes } from './reading-axes-panel.js';
import { openBookStatusPicker, getBookStatus, getSelectedClub } from './profile.js';

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

// ── Helpers ──────────────────────────────────────────────────────────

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

function isUpcomingEvent(book) {
    if (isSharedReading(book)) return sharedReadingStatus(book) !== 'hidden';
    return Boolean(book.meetingDate) && !(isPastTimedEvent(book) ?? isPast(book.meetingDate));
}

function formatDateFull(dateStr, timeStr) {
    const d = parseDate(dateStr);
    if (!d) return dateStr;
    const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
    const parts = dateStr.trim().split(' ')[0].split('-');
    let s = '';
    if (parts.length >= 3) s = `${d.getDate()} `;
    s += months[d.getMonth()];
    if (timeStr) s += `, ${timeStr}`;
    return s;
}

function getLogoSrc(club) {
    // Не зависим от флага hasLogo в db.js — просто смотрим по ID
    const logoMap = {
        cl1:  '/sok-logo.png',
        cl6:  '/chebykina-logo.png',
        cl7:  '/sok-ekb-logo.jpg',
        cl8:  '/svk-logo.jpg',       // Школа Великих книг
        cl9:  '/vsmysle-logo.png',
        cl12: '/dumay-logo.jpg',
        cl13: '/career-logo.png',    // Институт карьерного роста
        cl15: '/sync-logo.jpg',
        cl16: '/m-logo.jpg',         // Шалость удалась — карта Мародёров
        cl17: '/mgu-logo.jpg',
        cl18: '/sok-spb-logo.jpg',
        cl20: '/logo-friend-book.jpg',
        cl21: '/vlasenko-logo.jpg',
        cl22: '/chityli-logo.png',
        cl23: '/book-events-logo.jpg',
        cl24: '/lama-logo.jpg',
        cl25: '/bukva.jpg',          // Bukva Book Club, Белград
        cl26: '/bookz.jpg',          // Bookz Club, Москва
        cl27: '/dubai.jpg',          // Книжный клуб Дубай
        cl28: '/gromko-logo.jpg',    // Громко сказано, Москва
        cl30: '/shrift-logo.jpg',    // Шрифт, Казань
        cl31: '/alla-logo.jpg',      // Алла читает, Ереван
        cl32: '/chekhov-logo.jpg',   // Чехов и компания, Москва
        cl33: '/almaty-logo.jpg',
        cl34: '/peredelkino-logo.png',    // Book club Алматы
    };
    return club.logoUrl || logoMap[club.id] || null;
}

// ── Render club list ─────────────────────────────────────────────────

function buildClubCard(club, city, hasUpcoming) {
    const card = document.createElement('div');
    card.className = 'm-club-card';
    card.dataset.clubId = club.id;

    // Logo
    const logo = document.createElement('div');
    logo.className = 'm-club-logo';
    const logoSrc = getLogoSrc(club);
    if (logoSrc) {
        const img = document.createElement('img');
        img.src = logoSrc;
        img.alt = club.name;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => { img.replaceWith(document.createTextNode('🪐')); };
        logo.appendChild(img);
    } else {
        logo.textContent = '🪐';
    }
    logo.style.background = club.color ? `${club.color}22` : '';
    logo.style.boxShadow = club.color ? `0 0 0 2px ${club.color}55` : '';
    card.appendChild(logo);

    // Info
    const info = document.createElement('div');
    info.className = 'm-club-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'm-club-name';
    nameEl.textContent = club.name;
    info.appendChild(nameEl);

    const metaParts = [];
    if (city) metaParts.push(city.name);
    if (club.members > 0) {
        const label = club.memberLabel || 'участников';
        metaParts.push(`${club.members.toLocaleString('ru')} ${label}`);
    }
    if (metaParts.length) {
        const metaEl = document.createElement('div');
        metaEl.className = 'm-club-meta';
        metaEl.textContent = metaParts.join(' · ');
        info.appendChild(metaEl);
    }
    card.appendChild(info);

    // Upcoming badge
    const badge = document.createElement('div');
    badge.className = 'm-tag accent m-club-upcoming';
    badge.classList.toggle('hidden', !hasUpcoming);
    badge.textContent = '📅';
    badge.title = 'Есть ближайшие события';
    card.appendChild(badge);

    // Arrow
    const arrow = document.createElement('i');
    arrow.className = 'ph ph-caret-right m-club-arrow';
    card.appendChild(arrow);

    return card;
}

// ── Render club detail ───────────────────────────────────────────────

function buildClubMeetings(books, allowRegistration) {
    const list = document.createElement('div');
    list.className = 'm-club-events';
    books.forEach(book => {
        const cinema = isCinemaEvent(book);
        const reading = isSharedReading(book);
        const url = allowRegistration && book.registerUrl;
        const row = document.createElement(url ? 'a' : 'div');
        row.className = 'm-mini-event';
        if (url) {
            row.href = url;
            row.target = '_blank';
            row.rel = 'noopener noreferrer';
            if (reading) row.setAttribute('aria-label', `Присоединиться к чтению «${book.title}»`);
        }

        const date = document.createElement('div');
        date.className = 'm-mini-event-date';
        if (reading) {
            date.appendChild(createSharedReadingDate(book));
        } else {
            date.textContent = formatDateFull(book.meetingDate, book.meetingTime);
        }
        const info = document.createElement('div');
        info.className = 'm-mini-event-info';
        if (book.eventSeries) {
            const series = document.createElement('div');
            series.className = 'm-mini-event-location';
            series.textContent = book.eventSeries;
            info.appendChild(series);
        }
        const title = document.createElement('div');
        title.className = 'm-mini-event-title';
        title.textContent = cinema ? formatCinemaTitle(book) : book.title;
        if (cinema || reading) {
            const line = document.createElement('div');
            line.className = 'event-title-with-tag';
            line.append(title, cinema ? createCinemaTag() : createSharedReadingTag());
            info.appendChild(line);
        } else {
            info.appendChild(title);
        }
        if (book.eventDetails || book.host) {
            const details = document.createElement('div');
            details.className = 'm-mini-event-location';
            details.textContent = [book.host && `Ведёт ${book.host}`, book.eventDetails].filter(Boolean).join(' · ');
            info.appendChild(details);
        }
        if (book.location) {
            const location = document.createElement('div');
            location.className = 'm-mini-event-location';
            location.textContent = book.location;
            info.appendChild(location);
        }
        row.appendChild(date);
        if (cinema) row.appendChild(createCinemaCover(book));
        row.appendChild(info);
        if (url) {
            const arrow = document.createElement('i');
            arrow.className = 'ph ph-arrow-right m-mini-event-arrow';
            arrow.setAttribute('aria-hidden', 'true');
            row.appendChild(arrow);
        }
        list.appendChild(row);
    });
    return list;
}

function buildClubDetail(club, db, readingTools) {
    const container = document.getElementById('club-detail-content');
    container.innerHTML = '';

    const city = db.cities.find(c => c.id === club.cityId);
    const clubEntries = db.books.filter(b => b.clubId === club.id);
    const bookTools = getSelectedClub()?.clubId === club.id ? readingTools : null;
    const books = clubEntries.filter(book => !book.eventOnly && !isCinemaEvent(book));
    const upcomingBooks = clubEntries.filter(isUpcomingEvent)
        .sort((a, b) => eventStartDate(a).localeCompare(eventStartDate(b)));
    const pastBooks = clubEntries.filter(b => b.meetingDate && !b.statsOnly && !isUpcomingEvent(b))
        .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));

    // Hero
    const hero = document.createElement('div');
    hero.className = 'm-club-hero';

    const logoEl = document.createElement('div');
    logoEl.className = 'm-club-hero-logo';
    const logoSrc = getLogoSrc(club);
    if (logoSrc) {
        const img = document.createElement('img');
        img.src = logoSrc;
        img.alt = club.name;
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => { img.replaceWith(document.createTextNode('🪐')); };
        logoEl.appendChild(img);
    } else {
        logoEl.textContent = '🪐';
    }
    if (club.color) {
        logoEl.style.background = `${club.color}22`;
        logoEl.style.boxShadow = `0 0 0 2px ${club.color}55`;
    }
    hero.appendChild(logoEl);

    const heroInfo = document.createElement('div');
    heroInfo.className = 'm-club-hero-info';

    const heroName = document.createElement('div');
    heroName.className = 'm-club-hero-name';
    heroName.textContent = club.name;
    heroInfo.appendChild(heroName);

    const tags = document.createElement('div');
    tags.className = 'm-club-hero-tags';
    if (city) {
        const t = document.createElement('span');
        t.className = 'm-tag';
        t.innerHTML = `<i class="ph ph-map-pin"></i> ${city.name}`;
        tags.appendChild(t);
    }
    if (club.members > 0) {
        const t = document.createElement('span');
        t.className = 'm-tag accent';
        const label = club.memberLabel || 'участников';
        t.textContent = `${club.members.toLocaleString('ru')} ${label}`;
        tags.appendChild(t);
    }
    if (club.founded) {
        const t = document.createElement('span');
        t.className = 'm-tag';
        t.textContent = `с ${club.founded}`;
        tags.appendChild(t);
    }
    if (club.birthday) {
        const t = document.createElement('span');
        t.className = 'm-tag';
        t.textContent = `🎂 ДР: ${club.birthday}`;
        tags.appendChild(t);
    }
    if (club.organizer) {
        const t = document.createElement('span');
        t.className = 'm-tag';
        t.textContent = `орг.: ${club.organizer}`;
        tags.appendChild(t);
    }
    if (club.website?.startsWith('https://')) {
        const website = document.createElement('a');
        website.className = 'm-tag';
        website.href = club.website;
        website.target = '_blank';
        website.rel = 'noopener noreferrer';
        website.textContent = 'Сайт клуба';
        tags.appendChild(website);
    }
    heroInfo.appendChild(tags);
    hero.appendChild(heroInfo);
    container.appendChild(hero);

    if (club.id === 'cl17') {
        const results = document.createElement('section');
        results.className = 'm-archetype-block msu-results';
        results.innerHTML = `<h3><i class="ph ph-trophy"></i> Выбор читателей · 2026</h3>
            <p>Лучшие книги года</p>
            <div>«Воскресение» · Лев Толстой</div>
            <div>«Убить дракона» · Евгений Шварц</div>
            <p>Лучшая встреча</p>
            <div>«На маяк» · Вирджиния Вулф</div>
            <a href="#shelf=msu-2026"><i class="ph ph-star-four"></i> Карта клуба за 2026 год <i class="ph ph-arrow-right"></i></a>`;
        container.appendChild(results);
    }

    // Archetype (collapsible)
    if (club.archetype) {
        const block = document.createElement('div');
        block.className = 'm-archetype-block';

        const header = document.createElement('div');
        header.className = 'm-archetype-header';
        header.innerHTML = `
            <div class="m-archetype-title">🧬 ${club.archetype.title}</div>
            <i class="ph ph-caret-down m-archetype-caret"></i>`;
        block.appendChild(header);

        const body = document.createElement('div');
        body.className = 'm-archetype-body';
        body.innerHTML = club.archetype.description;
        block.appendChild(body);

        header.addEventListener('click', () => {
            block.classList.toggle('expanded');
        });

        container.appendChild(block);
    }

    const readingProfile = document.createElement('div');
    function refreshReadingProfile() {
        const profile = clubReadingProfiles(clubEntries, readingTools.axesFor).get(club.id);
        readingProfile.innerHTML = clubReadingAxes(profile, readingTools.getReadingTaste());
    }
    refreshReadingProfile();
    container.appendChild(readingProfile);

    // Upcoming events for this club
    if (upcomingBooks.length > 0) {
        const secTitle = document.createElement('div');
        secTitle.className = 'm-section-title';
        secTitle.innerHTML = `<i class="ph ph-calendar-check"></i> Предстоящие встречи`;
        container.append(secTitle, buildClubMeetings(upcomingBooks, true));
    }

    const recommendations = buildClubRecommendations(club.id);
    if (recommendations) container.appendChild(recommendations);

    if (pastBooks.length > 0) {
        const archive = document.createElement('details');
        archive.className = 'm-club-past-events';
        const summary = document.createElement('summary');
        summary.className = 'm-section-title';
        summary.textContent = 'Прошедшие встречи';
        archive.append(summary, buildClubMeetings(pastBooks, false));
        container.appendChild(archive);
    }

    // Book list
    const allYears = [...new Set(books.map(b => b.year).filter(Boolean))].sort((a, b) => b - a);
    let activeYear = 'all';

    const booksSecTitle = document.createElement('div');
    booksSecTitle.className = 'm-section-title';
    booksSecTitle.innerHTML = `<i class="ph ph-books"></i> Книги клуба`;
    container.appendChild(booksSecTitle);

    if (bookTools && books.some(isBookDiscussion)) {
        const key = 'bookuniverse_club_constellation_tip:' + club.id;
        try {
            if (!localStorage.getItem(key)) {
                const hint = document.createElement('div');
                hint.className = 'm-club-constellation-tip';
                hint.setAttribute('role', 'status');
                hint.innerHTML = '<i class="ph ph-asterisk" aria-hidden="true"></i><span>Отмечайте прочитанное закладкой. Значок созвездия открывает выбор реакции и добавляет книгу на вашу карту.</span><button type="button" aria-label="Закрыть подсказку"><i class="ph ph-x" aria-hidden="true"></i></button>';
                container.appendChild(hint);
                const remember = () => {
                    try { localStorage.setItem(key, 'seen'); } catch {}
                };
                const observer = new IntersectionObserver(entries => {
                    if (entries.some(entry => entry.isIntersecting)) {
                        remember();
                        observer.disconnect();
                    }
                });
                observer.observe(hint);
                hint.querySelector('button').addEventListener('click', () => {
                    remember();
                    observer.disconnect();
                    hint.remove();
                });
            }
        } catch {}
    }

    // Year pills
    if (allYears.length > 1) {
        const pillsWrap = document.createElement('div');
        pillsWrap.className = 'm-year-pills';

        const allPill = document.createElement('button');
        allPill.className = 'm-pill active';
        allPill.textContent = 'Все';
        allPill.dataset.year = 'all';
        pillsWrap.appendChild(allPill);

        allYears.forEach(y => {
            const pill = document.createElement('button');
            pill.className = 'm-pill';
            pill.textContent = String(y);
            pill.dataset.year = String(y);
            pillsWrap.appendChild(pill);
        });

        container.appendChild(pillsWrap);

        pillsWrap.addEventListener('click', e => {
            const pill = e.target.closest('.m-pill');
            if (!pill) return;
            pillsWrap.querySelectorAll('.m-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeYear = pill.dataset.year;
            renderBooksGrid();
        });
    }

    const booksGrid = document.createElement('div');
    booksGrid.className = 'm-books-grid';
    container.appendChild(booksGrid);

    function renderBooksGrid() {
        booksGrid.innerHTML = '';
        const filtered = activeYear === 'all'
            ? books
            : books.filter(b => String(b.year) === activeYear);

        if (filtered.length === 0) {
            booksGrid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text3);padding:16px">Нет книг</div>';
            return;
        }

        filtered.forEach(book => {
            const item = document.createElement('div');
            item.className = 'm-book-item';
            item.title = `${book.title}${book.author ? ' — ' + book.author : ''}`;

            const coverWrap = document.createElement('div');
            coverWrap.className = 'm-book-cover-wrap';
            coverWrap.style.background = book.color || 'var(--surface2)';

            if (book.coverUrl && !book.coverUrl.startsWith('data:image/svg')) {
                const img = document.createElement('img');
                img.src = book.coverUrl;
                img.alt = book.title;
                img.loading = 'lazy';
                img.referrerPolicy = 'no-referrer';
                img.onerror = () => { img.replaceWith(buildFallback(book)); };
                coverWrap.appendChild(img);
            } else {
                coverWrap.appendChild(buildFallback(book));
            }
            const award = book.bestYear === 2026 && book.clubId === 'cl17' &&
                (book.isBestMeeting ? 'Лучшая встреча' : book.isBestOfClub ? 'Книга года' : '');
            if (award || (book.genreRibbon && book.genreRibbon !== NONFICTION_GENRE)) {
                const ribbon = document.createElement('div');
                ribbon.className = 'm-book-ribbon';
                ribbon.textContent = award || book.genreRibbon;
                coverWrap.appendChild(ribbon);
            }

            // Quick status mark button
            const markBtn = document.createElement('button');
            markBtn.type = 'button';
            const status = getBookStatus(book);
            markBtn.className = `m-club-book-mark-btn ${status ? 'is-' + status : ''}`;
            markBtn.title = status === 'read' ? 'Прочитано' : (status === 'want' ? 'В планах' : 'Отметить книгу');
            markBtn.innerHTML = status === 'read'
                ? '<i class="ph-fill ph-check-circle"></i>'
                : (status === 'want' ? '<i class="ph-fill ph-bookmark-simple"></i>' : '<i class="ph ph-bookmark-simple"></i>');

            markBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openBookStatusPicker(book, book.review);
            });
            coverWrap.appendChild(markBtn);

            if (bookTools && isBookDiscussion(book)) {
                const reaction = reactionDetails(bookTools.getReaction(book));
                const constellation = document.createElement('button');
                constellation.type = 'button';
                constellation.className = 'm-club-constellation-btn' + (reaction?.weight ? ' is-rated' : '');
                constellation.title = reaction ? reaction.label : 'Выбрать реакцию для созвездия';
                constellation.setAttribute('aria-label', constellation.title + ' — ' + book.title);
                constellation.innerHTML = '<i class="ph ph-asterisk" aria-hidden="true"></i>';
                constellation.addEventListener('click', event => {
                    event.stopPropagation();
                    bookTools.rateClubBook(book);
                });
                coverWrap.appendChild(constellation);
            }
            item.appendChild(coverWrap);

            const titleEl = document.createElement('div');
            titleEl.className = 'm-book-title';
            titleEl.textContent = book.title;
            item.appendChild(titleEl);

            item.addEventListener('click', () => {
                openBookStatusPicker(book, book.review);
            });

            booksGrid.appendChild(item);
        });
    }

    renderBooksGrid();
    return { renderBooksGrid, refreshReadingProfile, revealBooks: () => booksSecTitle.scrollIntoView({ block: 'start' }) };
}

function buildFallback(book) {
    const fb = document.createElement('div');
    fb.className = 'm-book-fallback';
    fb.innerHTML = `
        <div class="m-book-fallback-title">${book.title}</div>
        ${book.author ? `<div class="m-book-fallback-author">${book.author}</div>` : ''}`;
    return fb;
}

// ── Main init ────────────────────────────────────────────────────────

export function initClubs(bookTools) {
    const db = getDB();
    const listEl = document.getElementById('clubs-list');
    const listView = document.getElementById('clubs-list-view');
    const detailView = document.getElementById('club-detail-view');
    const backBtn = document.getElementById('btn-clubs-back');

    // Only show clubs that have actual books (not tickerOnly)
    const visibleClubs = db.clubs.filter(c => !c.tickerOnly);

    // Group by city
    const byCityId = {};
    visibleClubs.forEach(club => {
        if (!byCityId[club.cityId]) byCityId[club.cityId] = [];
        byCityId[club.cityId].push(club);
    });

    // Build upcoming set for fast lookup
    const getUpcomingClubIds = () => new Set(db.books.filter(isUpcomingEvent).map(b => b.clubId));
    const upcomingClubIds = getUpcomingClubIds();
    const clubCards = new Map();

    // Render city groups
    db.cities.forEach(city => {
        const clubs = byCityId[city.id];
        if (!clubs || clubs.length === 0) return;

        const cityHeader = document.createElement('div');
        cityHeader.className = 'm-city-header';
        cityHeader.textContent = city.name;
        listEl.appendChild(cityHeader);

        clubs.forEach(club => {
            const card = buildClubCard(club, city, upcomingClubIds.has(club.id));
            clubCards.set(club.id, card);
            card.addEventListener('click', () => showDetail(club));
            listEl.appendChild(card);
        });
    });

    let selectedClub;
    let bookList;
    function renderDetail(club) {
        return buildClubDetail(club, db, bookTools);
    }
    function showDetail(club, { books = false } = {}) {
        selectedClub = club;
        listView.classList.add('hidden');
        detailView.classList.remove('hidden');
        bookList = renderDetail(club);
        detailView.scrollTop = 0;
        if (books) requestAnimationFrame(() => {
            if (selectedClub === club) bookList.revealBooks();
        });
    }

    function showList() {
        selectedClub = undefined;
        bookList = undefined;
        detailView.classList.add('hidden');
        listView.classList.remove('hidden');
    }

    backBtn.addEventListener('click', showList);
    // The map recomputes shelf defaults in the same event dispatch.
    function refreshBooks() {
        queueMicrotask(() => {
            bookList?.renderBooksGrid();
            bookList?.refreshReadingProfile();
        });
    }
    window.addEventListener('profileUpdated', refreshBooks);
    window.addEventListener('mapReactionUpdated', refreshBooks);
    window.addEventListener('readingAxesUpdated', () => bookList?.refreshReadingProfile());
    window.addEventListener('selectedClubUpdated', () => {
        if (selectedClub) bookList = renderDetail(selectedClub);
    });
    const sharedReadingClubs = new Set(db.books.filter(isSharedReading).map(book => book.clubId));
    watchSharedReadings(db.books, () => {
        const activeClubs = getUpcomingClubIds();
        for (const clubId of sharedReadingClubs) {
            clubCards.get(clubId)?.querySelector('.m-club-upcoming').classList.toggle('hidden', !activeClubs.has(clubId));
        }
        if (selectedClub && sharedReadingClubs.has(selectedClub.id)) bookList = renderDetail(selectedClub);
    });
    return (clubId, options) => {
        const club = visibleClubs.find(item => item.id === clubId);
        if (club) showDetail(club, options);
    };
}
