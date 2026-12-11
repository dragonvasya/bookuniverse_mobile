/**
 * events.js — Вкладка «События».
 * Адаптация events-panel.js + ticker.js логики.
 * Переиспользует: parseDate, buildRow, isUpcoming, makeGoogleCalendarUrl.
 */

import { getDB, NONFICTION_GENRE } from '@db';
import { buildClubAboutButton, populateArchetypeFilter } from './club-archetype.js';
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
    return !!book.meetingDate && !isPast(book.meetingDate);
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
    const title = encodeURIComponent(`Книжный клуб: ${book.title} (${club.name})`);
    const loc = encodeURIComponent(book.location || (city?.name === 'Онлайн' ? 'Онлайн' : city?.name || ''));
    const details = encodeURIComponent(
        `Обсуждение книги "${book.title}"\nАвтор: ${book.author}\nКлуб: ${club.name}\n\n` +
        (book.registerUrl ? `Регистрация: ${book.registerUrl}` : '')
    );
    let datesParam = '';
    if (book.meetingDate) {
        const d = parseDate(book.meetingDate);
        if (book.meetingTime) {
            const m = book.meetingTime.match(/(\d{1,2}):(\d{2})/);
            if (m && d) {
                d.setHours(parseInt(m[1]), parseInt(m[2]), 0);
                const end = new Date(d.getTime() + 2 * 60 * 60 * 1000);
                const fmt = (dt) => dt.toISOString().replace(/[-:]/g,'').split('.')[0] + 'Z';
                datesParam = `${fmt(d)}/${fmt(end)}`;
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

function buildCard(book, club, city, isTrending) {
    const soon = isSoon(book);

    const card = document.createElement('article');
    card.className = 'm-ev-card' + (soon ? ' is-soon' : '');

    // ── Date stripe ──
    const dateCol = document.createElement('div');
    dateCol.className = 'm-ev-date';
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
    card.appendChild(dateCol);

    // ── Cover ──
    const coverWrap = document.createElement('div');
    coverWrap.className = 'm-ev-cover';
    if (book.coverUrl && !book.coverUrl.startsWith('data:image/svg')) {
        const img = document.createElement('img');
        img.src = book.coverUrl;
        img.alt = book.title;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => { img.replaceWith(makePlaceholder()); };
        coverWrap.appendChild(img);
    } else {
        coverWrap.appendChild(makePlaceholder());
    }
    if (book.genreRibbon) {
        const ribbon = document.createElement('div');
        ribbon.className = 'm-ev-ribbon';
        ribbon.classList.toggle('is-nonfiction', book.genreRibbon === NONFICTION_GENRE);
        ribbon.textContent = book.genreRibbon;
        coverWrap.appendChild(ribbon);
    }
    card.appendChild(coverWrap);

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
    titleEl.textContent = book.title;
    info.appendChild(titleEl);

    if (book.author) {
        const authorEl = document.createElement('div');
        authorEl.className = 'm-ev-author';
        authorEl.textContent = book.author;
        info.appendChild(authorEl);
    }

    const meta = document.createElement('div');
    meta.className = 'm-ev-meta';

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
        regEl.setAttribute('aria-label', `Записаться на обсуждение «${book.title}»`);
        regEl.innerHTML = '<i class="ph ph-arrow-right" aria-hidden="true"></i> Записаться';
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
    const archetypeSelect = document.getElementById('filter-archetype');
    const dateRangeInput = document.getElementById('filter-date-range');
    const nonfictionFilter = document.getElementById('filter-nonfiction');
    listEl.addEventListener('click', (e) => {
        if (e.target.closest('.m-ev-trend')) openTrends();
    });

    // All upcoming events sorted by date
    const allEvents = db.books
        .filter(b => b.meetingDate && !b.statsOnly && !isPast(b.meetingDate))
        .sort((a, b) => {
            const da = (a.meetingDate || '').split(' ')[0].padEnd(10, '-01');
            const db2 = (b.meetingDate || '').split(' ')[0].padEnd(10, '-01');
            return da.localeCompare(db2);
        });

    // Update events badge in nav
    const badge = document.getElementById('nav-events-badge');

    // Populate city filter
    const clubsById = new Map(db.clubs.map(club => [club.id, club]));
    const citiesById = new Map(db.cities.map(city => [city.id, city]));
    const getCity = book => citiesById.get(clubsById.get(book.clubId)?.cityId);
    const matchesCity = book => !citySelect.value || getCity(book)?.name === citySelect.value;
    const matchesGenre = book => (book.genreRibbon === NONFICTION_GENRE) === nonfictionFilter.checked;
    const matchesArchetype = book => !archetypeSelect.value ||
        clubsById.get(book.clubId)?.archetype?.title === archetypeSelect.value;
    populateArchetypeFilter(archetypeSelect, allEvents.map(book => clubsById.get(book.clubId)));
    const cityNames = new Set(allEvents.map(book => getCity(book)?.name).filter(Boolean));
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
            if (!matchesGenre(book) || !matchesCity(book) || !matchesArchetype(book)) return;
            const club = clubsById.get(book.clubId);
            const dateStr = (book.meetingDate || '').trim().split(' ')[0];
            if (!dateStr) return;
            if (!map.has(dateStr)) map.set(dateStr, []);
            map.get(dateStr).push({ book, club });
        });
        return map;
    }

    let selectedDateRange = [];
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
                const currentEvents = getEventDates().get(key);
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
        const matchingEvents = allEvents.filter(book => matchesGenre(book) && matchesArchetype(book));
        if (badge) {
            badge.textContent = matchingEvents.length;
            badge.classList.toggle('hidden', matchingEvents.length === 0);
        }

        const filtered = matchingEvents.filter(book => {
            if (!matchesCity(book)) return false;
            if (selectedDateRange.length > 0) {
                const bookDate = parseDate(book.meetingDate);
                if (!bookDate) return false;
                const start = selectedDateRange[0];
                const end = selectedDateRange.length === 2 ? selectedDateRange[1] : selectedDateRange[0];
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
        render();
        if (fp) fp.redraw();
    }
    citySelect.addEventListener('change', updateFilters);
    archetypeSelect.addEventListener('change', updateFilters);
    nonfictionFilter.addEventListener('change', updateFilters);

    window.addEventListener('profileUpdated', render);

    render();
}
