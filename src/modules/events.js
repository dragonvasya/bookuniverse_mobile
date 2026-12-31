/**
 * events.js — Вкладка «События».
 * Адаптация events-panel.js + ticker.js логики.
 * Переиспользует: parseDate, buildRow, isUpcoming, makeGoogleCalendarUrl.
 */

import { getDB, NONFICTION_GENRE } from '@db';
import { createEventFilters } from '../event-filters.js';
import { isPastTimedEvent } from '../event-time.js';
import { createCinemaCover, createCinemaTag, formatCinemaTitle, isCinemaEvent } from '../cinema-event.js';
import { createSharedReadingDate, createSharedReadingTag, eventStartDate, isSharedReading, sharedReadingStatus, watchSharedReadings } from '../shared-reading.js';
import { buildClubAboutButton } from './club-archetype.js';
import { openBookStatusPicker, getBookStatus } from './profile.js';

const MONTHS_RU = ['января','февраля','марта','апреля','мая','июня',
                   'июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_SHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

// ── Helpers (переиспользованы из events-panel.js / ticker.js) ──────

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

function isUpcoming(book) {
    return Boolean(book.meetingDate) && !(isPastTimedEvent(book) ?? isPast(book.meetingDate));
}

function isSoon(book) {
    if (!book.meetingDate) return false;
    const d = parseDate(book.meetingDate);
    if (!d) return false;
    const diff = d - TODAY;
    return diff >= 0 && diff < 7 * 24 * 60 * 60 * 1000;
}

function formatDay(dateStr) {
    const d = parseDate(dateStr);
    if (!d) return '';
    const parts = dateStr.trim().split(' ')[0].split('-');
    if (parts.length < 3) return '';
    return String(d.getDate());
}

function formatMonth(dateStr) {
    const d = parseDate(dateStr);
    if (!d) return '';
    return MONTHS_RU[d.getMonth()];
}

function formatMonthShort(dateStr) {
    const d = parseDate(dateStr);
    if (!d) return '';
    return MONTHS_SHORT[d.getMonth()];
}

export function makeGoogleCalendarUrl(book, club, city) {
    const cinema = isCinemaEvent(book);
    const eventTitle = cinema ? `Кинопоказ: ${formatCinemaTitle(book)}` : `${book.eventSeries || 'Книжный клуб'}: ${book.title}`;
    const title = encodeURIComponent(`${eventTitle} (${club.name})`);
    const loc = encodeURIComponent(book.location || (city?.name === 'Онлайн' ? 'Онлайн' : city?.name || ''));
    const description = cinema
        ? `Кинопоказ «${formatCinemaTitle(book)}»\n${book.director ? `Режиссёр: ${book.director}\n` : ''}`
        : book.eventOnly ? `${book.title}\n${book.eventDetails || ''}\n`
        : `Обсуждение книги "${book.title}"\nАвтор: ${book.author}\n`;
    const details = encodeURIComponent(
        description + (book.host ? `Ведёт ${book.host}\n` : '') + `Клуб: ${club.name}\n\n` +
        (book.registerUrl ? `Регистрация: ${book.registerUrl}` : '')
    );
    let datesParam = '';
    if (book.meetingDate) {
        const d = parseDate(book.meetingDate);
        if (book.meetingTime) {
            const m = book.meetingTime.match(/(\d{1,2}):(\d{2})/);
            if (m && d) {
                const [, hour, minute] = m;
                const start = book.meetingUtcOffset
                    ? new Date(`${book.meetingDate.slice(0, 10)}T${hour.padStart(2, '0')}:${minute}:00${book.meetingUtcOffset}`)
                    : new Date(d.setHours(Number(hour), Number(minute), 0, 0));
                const end = new Date(start.getTime() + (book.meetingDurationMinutes ?? 120) * 60 * 1000);
                const fmt = (dt) => dt.toISOString().replace(/[-:]/g,'').split('.')[0] + 'Z';
                datesParam = `${fmt(start)}/${fmt(end)}`;
            }
        }
        if (!datesParam && d) {
            const ds = book.meetingDate.replace(/-/g,'');
            datesParam = `${ds}/${ds}`;
        }
    }
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${datesParam}&details=${details}&location=${loc}`;
}

// ── Card builder (адаптирован из events-panel.js buildRow) ───────────

function buildEventDate(book) {
    const dateCol = document.createElement('div');
    dateCol.className = 'm-ev-date';
    if (isSharedReading(book)) {
        dateCol.appendChild(createSharedReadingDate(book));
        return dateCol;
    }
    const day = formatDay(book.meetingDate);
    const mon = formatMonthShort(book.meetingDate);
    const time = book.meetingTime || '';
    if (day) {
        const dayEl = document.createElement('div');
        dayEl.className = 'm-ev-day';
        dayEl.textContent = day;
        dateCol.appendChild(dayEl);
    }
    if (mon) {
        const monEl = document.createElement('div');
        monEl.className = 'm-ev-month';
        monEl.textContent = mon;
        dateCol.appendChild(monEl);
    }
    if (time) {
        const timeEl = document.createElement('div');
        timeEl.className = 'm-ev-time';
        timeEl.textContent = time;
        dateCol.appendChild(timeEl);
    }
    return dateCol;
}

function buildCard(book, club, city, isTrending) {
    const soon = isSoon(book);
    const cinema = isCinemaEvent(book);
    const reading = isSharedReading(book);
    const card = document.createElement('article');
    card.className = 'm-ev-card' + (soon ? ' is-soon' : '');

    card.appendChild(buildEventDate(book));
    card.appendChild(cinema ? createCinemaCover(book) : buildBookCover(book));

    // ── Info ──
    const info = document.createElement('div');
    info.className = 'm-ev-info';

    if (club) {
        const clubLine = document.createElement('div');
        clubLine.className = 'event-club-line';
        const clubEl = document.createElement('div');
        clubEl.className = 'm-ev-club';
        clubEl.textContent = club.name;
        clubLine.appendChild(clubEl);
        const aboutButton = buildClubAboutButton(club);
        if (aboutButton) clubLine.appendChild(aboutButton);
        info.appendChild(clubLine);
    }

    const titleEl = document.createElement('div');
    titleEl.className = 'm-ev-title';
    titleEl.textContent = cinema ? formatCinemaTitle(book) : book.title;
    if (cinema || reading) {
        const line = document.createElement('div');
        line.className = 'event-title-with-tag';
        line.append(titleEl, cinema ? createCinemaTag() : createSharedReadingTag());
        info.appendChild(line);
    } else {
        info.appendChild(titleEl);
    }

    const creator = cinema ? book.director : book.author;
    if (creator) {
        const authorEl = document.createElement('div');
        authorEl.className = 'm-ev-author';
        authorEl.textContent = creator;
        info.appendChild(authorEl);
    }

    const meta = document.createElement('div');
    meta.className = 'm-ev-meta';

    if (book.eventSeries || book.host || book.eventDetails) {
        const program = document.createElement('div');
        program.className = 'm-ev-program';
        program.textContent = [book.eventSeries, book.host && `Ведёт ${book.host}`, book.eventDetails].filter(Boolean).join(' · ');
        info.appendChild(program);
    }

    const locationText = book.location || (club?.isCentral ? 'Онлайн' : city?.name || null);
    if (locationText) {
        const locEl = document.createElement('div');
        locEl.className = 'm-ev-location';
        locEl.innerHTML = `<i class="ph ph-map-pin"></i> ${locationText}`;
        meta.appendChild(locEl);
    }

    if (book.registerUrl) {
        const regEl = document.createElement('a');
        regEl.className = 'm-ev-register';
        regEl.href = book.registerUrl;
        regEl.target = '_blank';
        regEl.rel = 'noopener noreferrer';
        const action = reading ? 'Присоединиться к чтению' : `Записаться на ${cinema ? 'кинопоказ' : 'обсуждение'}`;
        regEl.setAttribute('aria-label', `${action} «${book.title}»`);
        regEl.innerHTML = `<i class="ph ph-arrow-right" aria-hidden="true"></i> ${reading ? 'Присоединиться' : 'Записаться'}`;
        meta.appendChild(regEl);
    }

    if (book.price) {
        const priceEl = document.createElement('div');
        priceEl.className = 'm-ev-price';
        priceEl.textContent = book.price;
        meta.appendChild(priceEl);
    }

    if (isTrending) {
        const trendBtn = document.createElement('button');
        trendBtn.type = 'button';
        trendBtn.className = 'm-ev-trend';
        trendBtn.innerHTML = '<i class="ph-fill ph-fire" aria-hidden="true"></i> Тренд';
        meta.appendChild(trendBtn);
    }

    info.appendChild(meta);
    card.appendChild(info);

    if (cinema || book.eventOnly) return card;

    // ── Bookmark Action ──
    const bookmarkBtn = document.createElement('button');
    bookmarkBtn.type = 'button';
    const status = getBookStatus(book);
    bookmarkBtn.className = `m-ev-bookmark-btn ${status ? 'is-' + status : ''}`;
    bookmarkBtn.title = status === 'read' ? 'Прочитано' : (status === 'want' ? 'В планах' : 'Отметить книгу');
    bookmarkBtn.innerHTML = status === 'read'
        ? '<i class="ph-fill ph-check-circle"></i>'
        : (status === 'want' ? '<i class="ph-fill ph-bookmark-simple"></i>' : '<i class="ph ph-bookmark-simple"></i>');

    bookmarkBtn.addEventListener('click', () => {
        openBookStatusPicker(book);
    });
    card.appendChild(bookmarkBtn);

    return card;
}

function buildBookCover(book) {
    const coverWrap = document.createElement('div');
    coverWrap.className = 'm-ev-cover';
    if (book.isAnniversary && book.eventOnly) coverWrap.classList.add('is-anniversary');
    if (book.coverUrl && !book.coverUrl.startsWith('data:image/svg')) {
        const img = document.createElement('img');
        img.src = book.coverUrl;
        img.alt = book.title;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => img.replaceWith(makePlaceholder());
        coverWrap.appendChild(img);
    } else {
        coverWrap.appendChild(makePlaceholder());
    }
    if (book.genreRibbon && book.genreRibbon !== NONFICTION_GENRE) {
        const ribbon = document.createElement('div');
        ribbon.className = 'm-ev-ribbon';
        ribbon.textContent = book.genreRibbon;
        coverWrap.appendChild(ribbon);
    }
    return coverWrap;
}

function makePlaceholder() {
    const el = document.createElement('div');
    el.className = 'm-ev-cover-ph';
    el.textContent = '📖';
    return el;
}

// ── Filter helpers ───────────────────────────────────────────────────

function getMonthKey(dateStr) {
    const d = parseDate(dateStr);
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthOption(key) {
    const [y, m] = key.split('-');
    return `${MONTHS_RU[parseInt(m) - 1]} ${y}`;
}

// ── Main init ────────────────────────────────────────────────────────

export function initEvents(trendingBooks, openTrends) {
    const db = getDB();
    const listEl = document.getElementById('events-list');
    const citySelect = document.getElementById('filter-city');
    const dateRangeInput = document.getElementById('filter-date-range');
    const filters = createEventFilters(db, document.getElementById('page-events'), updateFilters);
    listEl.addEventListener('click', (e) => {
        if (e.target.closest('.m-ev-trend')) openTrends();
    });

    const allEvents = db.books
        .filter(b => !b.statsOnly && (isSharedReading(b) || isUpcoming(b)))
        .sort((a, b) => {
            const first = eventStartDate(a).padEnd(10, '-01');
            const second = eventStartDate(b).padEnd(10, '-01');
            return first.localeCompare(second);
        });

    // Update events badge in nav
    const badge = document.getElementById('nav-events-badge');

    // Populate city filter
    const clubsById = new Map(db.clubs.map(club => [club.id, club]));
    const citiesById = new Map(db.cities.map(city => [city.id, city]));
    const getCity = book => citiesById.get(clubsById.get(book.clubId)?.cityId);
    const matchesCity = book => !citySelect.value || getCity(book)?.name === citySelect.value;
    const matchesTags = book => filters.matches(filters.tagsFor(book));
    const isListed = book => !isSharedReading(book) || sharedReadingStatus(book) !== 'hidden';
    const cityNames = new Set(allEvents.filter(isListed).map(book => getCity(book)?.name).filter(Boolean));
    cityNames.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        citySelect.appendChild(opt);
    });

    function toDateKey(date) {
        if (!date) return '';
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function getEventDates() {
        const map = new Map();
        allEvents.forEach(book => {
            if (!isListed(book) || !matchesTags(book) || !matchesCity(book)) return;
            const club = clubsById.get(book.clubId);
            const dateStr = eventStartDate(book);
            if (!dateStr) return;
            if (!map.has(dateStr)) map.set(dateStr, []);
            map.get(dateStr).push({ book, club });
        });
        return map;
    }

    let selectedDateRange = [];
    let eventDates = getEventDates();
    const clearDateBtn = document.getElementById('btn-clear-date');
    let fp = null;

    if (dateRangeInput && window.flatpickr) {
        fp = window.flatpickr(dateRangeInput, {
            mode: 'range',
            locale: window.flatpickr.l10ns.ru,
            dateFormat: 'd.m.Y',
            disableMobile: true, // forces custom flatpickr UI on mobile instead of native
            onReady: function(selectedDates, dateStr, instance) {
                if (instance.calendarContainer && !instance.calendarContainer.querySelector('.m-fp-legend')) {
                    const legend = document.createElement('div');
                    legend.className = 'm-fp-legend';
                    legend.innerHTML = '<span class="m-fp-legend-dot"></span><span>Даты со встречами клубов</span>';
                    instance.calendarContainer.appendChild(legend);
                }
            },
            onDayCreate: function(dObj, dStr, instance, dayElem) {
                if (!dayElem.dateObj) return;
                const key = toDateKey(dayElem.dateObj);
                const currentEvents = eventDates.get(key);
                if (currentEvents && currentEvents.length > 0) {
                    dayElem.classList.add('has-event');
                    const dot = document.createElement('span');
                    dot.className = 'm-fp-event-dot';
                    dayElem.appendChild(dot);

                    const titles = currentEvents.map(e => `• ${e.book.title} (${e.club?.name || ''})`).join('\n');
                    dayElem.setAttribute('title', `События (${currentEvents.length}):\n${titles}`);
                }
            },
            onChange: function(selectedDates) {
                selectedDateRange = selectedDates;
                if (clearDateBtn) {
                    clearDateBtn.classList.toggle('hidden', selectedDates.length === 0);
                }
                render();
            }
        });
    }

    if (clearDateBtn) {
        clearDateBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (fp) fp.clear();
            selectedDateRange = [];
            clearDateBtn.classList.add('hidden');
            render();
        });
    }

    // Render function
    function render() {
        const taggedEvents = allEvents.filter(book => isListed(book) && matchesTags(book));
        if (badge) {
            badge.textContent = taggedEvents.length;
            badge.classList.toggle('hidden', taggedEvents.length === 0);
        }

        const filtered = taggedEvents.filter(book => {
            if (!matchesCity(book)) return false;
            if (selectedDateRange.length > 0) {
                const start = selectedDateRange[0];
                const end = selectedDateRange.length === 2 ? selectedDateRange[1] : selectedDateRange[0];
                if (isSharedReading(book)) {
                    return book.sharedReading.startsOn <= toDateKey(end) && book.sharedReading.endsOn >= toDateKey(start);
                }
                const bookDate = parseDate(book.meetingDate);
                if (!bookDate) return false;
                const endOfDay = new Date(end);
                endOfDay.setHours(23, 59, 59, 999);
                if (bookDate < start || bookDate > endOfDay) return false;
            }
            return true;
        });

        listEl.innerHTML = '';

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'm-empty';
            empty.innerHTML = `<i class="ph ph-calendar-x"></i><p>Нет событий по выбранным фильтрам</p>`;
            listEl.appendChild(empty);
            return;
        }

        filtered.forEach(book => {
            const club = clubsById.get(book.clubId);
            const city = getCity(book);
            listEl.appendChild(buildCard(book, club, city, trendingBooks.has(book)));
        });
    }

    function updateFilters() {
        eventDates = getEventDates();
        render();
        if (fp) fp.redraw();
    }
    citySelect.addEventListener('change', updateFilters);

    window.addEventListener('profileUpdated', render);

    render();
    watchSharedReadings(allEvents, updateFilters);
}
