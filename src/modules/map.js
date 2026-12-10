/**
 * map.js — Вкладка «Карта».
 * Яндекс Карты JS API v3. Маркеры мест встреч клубов.
 */

import { getDB } from '@db';
import { escapeHtml } from './stats.js';

const YANDEX_API_KEY = 'd101f5c4-678b-423e-aee2-54dd8b6250c3';

// ── Места встреч (захардкоженные координаты) ──────────────────────────
const VENUES = [
    {
        id: 'sok_msk',
        name: 'SOK Rybakov Tower',
        address: 'Москва, Ленинградский проспект, 36с11',
        room: '103 переговорная',
        lat: 55.7883,
        lng: 37.5679,
        clubIds: ['cl1'],
    },
    {
        id: 'tower_a',
        name: 'БЦ Tower A',
        address: 'Москва, Бумажный проезд, 19с1',
        room: 'ауд. 807 / 911',
        lat: 55.7895,
        lng: 37.5856,
        clubIds: ['cl14'],
    },
    {
        id: 'sok_spb',
        name: 'SOK Достоевский',
        address: 'Санкт-Петербург, Щербаков пер., 17/3с2',
        room: '2 этаж, 201 переговорная',
        lat: 59.9288,
        lng: 30.3413,
        clubIds: ['cl18'],
    },
    {
        id: 'seno',
        name: 'Пространство SENO',
        address: 'Санкт-Петербург, Гороховая ул., 49',
        lat: 59.9254,
        lng: 30.3208,
        clubIds: ['cl9'],
    },
    {
        id: 'lib172',
        name: 'Лекторий Библиотеки №172',
        address: 'Москва, ул. Новаторов, 14 к.1',
        lat: 55.6881,
        lng: 37.5207,
        clubIds: ['cl17'],
    },
    {
        id: 'lib16',
        name: 'Библиотека №16',
        address: 'Москва, Новоспасский пер., 5',
        lat: 55.7406,
        lng: 37.6573,
        clubIds: ['cl23'],
    },
    {
        id: 'ekb',
        name: 'SOK Екатеринбург',
        address: 'Екатеринбург, ул. Декабристов, 69',
        lat: 56.8389,
        lng: 60.5951,
        clubIds: ['cl7'],
    },
    {
        id: 'skolkovo',
        name: 'Технопарк «Сколково»',
        address: 'Москва, Большой бульвар, 42, стр. 1',
        room: 'Капсула №2',
        lat: 55.6851,
        lng: 37.3351,
        clubIds: ['cl10'],
    },
    {
        id: 'lama',
        name: 'Книжный клуб «Лама»',
        address: 'Москва, 2-й Троицкий переулок, 6А, стр. 3',
        lat: 55.7752,
        lng: 37.6226,
        clubIds: ['cl24'],
    },
    {
        id: 'investoro',
        name: 'Investoro (Skolkovo Alumni)',
        address: 'Москва, Новинский бульвар, 31',
        lat: 55.7578,
        lng: 37.5826,
        clubIds: ['cl11'],
    },
    {
        id: 'chekhov',
        name: 'Чехов и компания',
        address: 'Москва, Гончарная ул., 26, к. 1',
        lat: 55.7429,
        lng: 37.6492,
        clubIds: ['cl32'],
    },
    {
        id: 'gromko',
        name: 'Громко сказано',
        address: 'Москва, Бауманская ул., 58/25, с. 14',
        room: 'Библиотека им. Н.А. Некрасова, 5 этаж',
        lat: 55.7671,
        lng: 37.6786,
        clubIds: ['cl28'],
    },
    {
        id: 'georges',
        name: 'George’s',
        address: 'Ереван, ул. Сарьяна, 19',
        lat: 40.1859,
        lng: 44.5079,
        clubIds: ['cl31'],
    },
    {
        id: 'pronto_evn', name: 'Pronto', address: 'Ереван, ул. Езника Кохбаци, 16',
        lat: 40.180295, lng: 44.509807, clubIds: ['cl31'], city: 'evn', eventOnly: true,
        websiteUrl: 'https://www.instagram.com/pronto_evn/',
    },
    {
        id: 'santo_giovanni', name: 'Санто Джованни', address: 'Москва, ул. Петровка, 34, стр. 1',
        lat: 55.768704, lng: 37.613332, clubIds: ['cl16'], city: 'msk', eventOnly: true,
    },
    {
        id: 'chere_maman', name: 'Chère Maman', address: 'Москва, Трубная ул., 26, корп. 1',
        lat: 55.770736, lng: 37.625585, clubIds: ['cl19'], city: 'msk', eventOnly: true,
    },
    {
        id: 'almaty_city', name: 'Алматы', address: 'Площадка уточняется',
        lat: 43.2389, lng: 76.8897, clubIds: ['cl33'], city: 'ala', cityOnly: true,
    },
    {
        id: 'noda',
        name: 'Noda Space',
        address: 'Kralja Milana 4, Beograd',
        lat: 44.8043,
        lng: 20.4644,
        clubIds: ['cl25'],
    },
    {
        id: 'sarenok',
        type: 'reading_spot',
        name: '«Сарёнок»',
        address: 'ул. Малая Никитская, 20с1',
        metro: '«Баррикадная»',
        hours: 'Ежедневно с 10:00 до 21:00',
        lat: 55.7595,
        lng: 37.5906,
        logo: '/reading-place-logo.jpg',
        color: '#f5a2b3',
        badge: 'Уютные места для чтения · выбор клуба Book Events',
        description: '«Сарёнок» — атмосферное пространство, где проходят лекции, творческие вечера, спектакли и тематические мероприятия, не только литературные.<br><br>Попадаешь внутрь — и хочется задержаться, рассмотреть все детали, сделать стильные фотографии.<br><br>Здесь также можно купить книги: ассортимент небольшой, но разнообразный и интересный. А еще можно взять кофе в местной кофейне «Кафёнок» и просто посидеть за столиком, почитать книгу, поработать или пообщаться с друзьями.',
        clubIds: ['cl23'],
    },
    {
        id: 'ozero',
        type: 'reading_spot',
        name: 'Книжный магазин «Озеро»',
        subtitle: 'Книги и карты',
        address: 'Подколокольный пер., 11/11/1',
        metro: '«Китай-город»',
        hours: 'Ежедневно с 11:00 до 22:00',
        lat: 55.7528,
        lng: 37.6433,
        logo: '/reading-place-logo.jpg',
        color: '#f5a2b3',
        badge: 'Уютные места для чтения · выбор клуба Book Events',
        telegramUrl: 'https://t.me/ozerobooks',
        eventsUrl: 'https://ozerobooks.ru/osenvozere/',
        description: '📚 Новая точка притяжения книголюбов, появившаяся на картах этим летом.<br>Магазин находится в самом старом жилом доме Москвы, на Хитровке. Внутри — стеллажи и столы с внимательно отобранными книгами, графический кабинет с книгами по теме графики и иллюстрации, а также кафе.<br><br>Здесь встретишь современную интеллектуальную литературу, книги независимых издательств и книги на иностранных языках. Художественная литература соседствует с нон-фикшном. Пока ходишь по магазину, ловишь приятную атмосферу нишевого книжного, где на полках не бестселлеры, пестрящие обложками в сетевых или у блогеров, а избранная литература. Есть где задержаться и что поизучать.<br><br>А еще в «Озере» проходят интересные мероприятия.',
        clubIds: ['cl23'],
    },
    {
        id: 'peredelkino',
        name: 'Дом творчества Переделкино',
        address: 'Москва, посёлок ДСК «Мичуринец», ул. Погодина, 4',
        lat: 55.6615,
        lng: 37.3325,
        clubIds: ['cl34'],
    },
    {
        id: 'pushkin_museum',
        name: 'ГМИИ им. А. С. Пушкина',
        address: 'Москва, ул. Волхонка, 12',
        room: 'Главное здание, зал № 29',
        lat: 55.746944,
        lng: 37.606111,
        clubIds: ['cl34'],
        city: 'msk',
        eventOnly: true,
    },
];

const MONTHS_SHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

function parseDate(s) {
    if (!s) return null;
    const p = s.trim().split(' ')[0].split('-').map(Number);
    if (p.length < 2 || isNaN(p[0])) return null;
    return new Date(p[0], p[1] - 1, p[2] || 1);
}

function isPast(s) {
    const d = parseDate(s);
    if (!d) return false;
    const parts = s.trim().split(' ')[0].split('-');
    if (parts.length < 3) {
        return new Date(d.getFullYear(), d.getMonth() + 1, 0) < TODAY;
    }
    return d < TODAY;
}

function formatEventDate(dateStr, timeStr) {
    const d = parseDate(dateStr);
    if (!d) return '';
    const day = d.getDate();
    const mon = MONTHS_SHORT[d.getMonth()];
    return `${day} ${mon}${timeStr ? ' · ' + timeStr : ''}`;
}

// ── Загрузка Яндекс Карты ─────────────────────────────────────────────

function loadYmaps() {
    return new Promise((resolve, reject) => {
        const fail = () => {
            clearTimeout(timeout);
            reject(new Error('Yandex Maps did not load'));
        };
        const timeout = setTimeout(fail, 8000);
        const script = document.createElement('script');
        script.id = 'ymaps-script';
        script.src = `https://api-maps.yandex.ru/2.1/?apikey=${YANDEX_API_KEY}&lang=ru_RU`;
        script.onerror = fail;
        script.onload = () => {
            if (!window.ymaps) return fail();
            window.ymaps.ready(() => {
                clearTimeout(timeout);
                resolve(window.ymaps);
            }, fail);
        };
        document.head.appendChild(script);
    });
}

// ── Popup builder ─────────────────────────────────────────────────────

function buildPopup(venue, clubs, db) {
    if (venue.type === 'reading_spot') {
        const titleHtml = venue.telegramUrl
            ? `<a href="${venue.telegramUrl}" target="_blank" rel="noopener" class="m-map-popup-venue-link">${venue.name} ↗</a>`
            : venue.name;
        const subtitleHtml = venue.subtitle
            ? `<div class="m-map-popup-subtitle">${venue.subtitle}</div>`
            : '';
        const metaLines = [
            `<div>📍 Адрес: ${venue.address}</div>`,
            venue.metro ? `<div>Ⓜ️ ${venue.metro}</div>` : '',
            venue.hours ? `<div>🕘 ${venue.hours}</div>` : ''
        ].filter(Boolean).join('');

        const actions = [
            venue.telegramUrl
                ? `<a class="m-map-popup-btn" href="${venue.telegramUrl}" target="_blank" rel="noopener">Telegram-канал →</a>`
                : '',
            venue.eventsUrl
                ? `<a class="m-map-popup-btn" href="${venue.eventsUrl}" target="_blank" rel="noopener">Афиша ближайших на их сайте →</a>`
                : ''
        ].filter(Boolean).join(' ');

        return `<div class="m-map-popup m-map-popup-reading">
            <div class="m-map-popup-curated">
                <img src="/book-events-logo.jpg" alt="Book Events" class="m-map-popup-curated-logo" />
                <span>${venue.badge || 'Уютные места для чтения · выбор клуба Book Events'}</span>
            </div>
            <div class="m-map-popup-venue">${titleHtml}</div>
            ${subtitleHtml}
            <div class="m-map-popup-desc">${venue.description || ''}</div>
            <div class="m-map-popup-spot-meta">${metaLines}</div>
            ${actions ? `<div class="m-map-popup-actions">${actions}</div>` : ''}
          </div>`;
    }

    const venueClubs = venue.clubIds
        .map(id => clubs.find(c => c.id === id))
        .filter(Boolean);

    const clubsHtml = venueClubs.map(club => {
        const books = db.books
            .filter(book => book.clubId === club.id && book.meetingDate && !book.statsOnly)
            .filter(book => book.venueId ? book.venueId === venue.id : !venue.eventOnly && !isPast(book.meetingDate))
            .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
        const meetings = venue.eventOnly ? books : books.slice(0, 1);
        const dot = `<span class="m-map-popup-dot" style="background:${club.color}"></span>`;
        const eventHtml = meetings.map(book => {
            const past = isPast(book.meetingDate);
            return `<div class="m-map-popup-event">
                <span class="m-map-popup-date">${escapeHtml(formatEventDate(book.meetingDate, book.meetingTime))}</span>
                <span class="m-map-popup-book">«${escapeHtml(book.title)}»${past ? ' · прошла' : ''}</span>
                ${!past && book.registerUrl ? `<a class="m-map-popup-btn" href="${escapeHtml(book.registerUrl)}" target="_blank" rel="noopener noreferrer">Записаться →</a>` : ''}
            </div>`;
        }).join('');

        return `<div class="m-map-popup-club">
            <div class="m-map-popup-clubname">${dot}${escapeHtml(club.name)}</div>
            ${eventHtml || '<div class="m-map-popup-noevents">Нет ближайших событий</div>'}
          </div>`;
    }).join('');

    const mapUrl = `https://yandex.com/maps/?text=${encodeURIComponent(venue.cityOnly ? venue.name : venue.address)}`;
    const actions = venue.eventOnly || venue.cityOnly ? `<div class="m-map-popup-actions">
        <a class="m-map-popup-btn" href="${mapUrl}" target="_blank" rel="noopener noreferrer">Открыть на карте ↗</a>
        ${venue.websiteUrl ? `<a class="m-map-popup-btn" href="${venue.websiteUrl}" target="_blank" rel="noopener noreferrer">Страница площадки ↗</a>` : ''}
    </div>` : '';

    return `<div class="m-map-popup">
        <div class="m-map-popup-venue">${venue.name}</div>
        <div class="m-map-popup-addr">${venue.address}${venue.room ? ' · ' + venue.room : ''}</div>
        <div class="m-map-popup-clubs">${clubsHtml}</div>
        ${actions}
      </div>`;
}

function getLogoSrc(club) {
    const logoMap = {
        cl1:  '/sok-logo.png',
        cl6:  '/chebykina-logo.png',
        cl7:  '/sok-ekb-logo.jpg',
        cl8:  '/svk-logo.jpg',
        cl9:  '/vsmysle-logo.png',
        cl12: '/dumay-logo.jpg',
        cl13: '/career-logo.png',
        cl15: '/sync-logo.jpg',
        cl16: '/m-logo.jpg',
        cl17: '/mgu-logo.jpg',
        cl18: '/sok-spb-logo.jpg',
        cl20: '/logo-friend-book.jpg',
        cl21: '/vlasenko-logo.jpg',
        cl22: '/chityli-logo.png',
        cl23: '/book-events-logo.jpg',
        cl24: '/lama-logo.jpg',
        cl25: '/bukva.jpg',
        cl26: '/bookz.jpg',
        cl27: '/dubai.jpg',
        cl28: '/gromko-logo.jpg',
        cl30: '/shrift-logo.jpg',
        cl31: '/alla-logo.jpg',
        cl32: '/chekhov-logo.jpg',
        cl33: '/almaty-logo.jpg',
        cl34: '/peredelkino-logo.png',
    };
    return logoMap[club.id] || null;
}

// ── Custom placemark layout ───────────────────────────────────────────

function buildPlacemarkHtml(club, venue) {
    const logoUrl = venue?.logo || getLogoSrc(club);
    const pinColor = venue?.color || club?.color || '#f5a2b3';
    const altText = venue?.name || club?.name || '';
    const content = logoUrl
        ? `<img class="m-map-pin-logo" src="${logoUrl}" alt="${altText}" />`
        : `<i class="ph ph-book-open"></i>`;
    const extraClass = venue?.type === 'reading_spot' ? ' is-reading-spot' : '';

    return `<div class="m-map-pin${extraClass}" style="background:${pinColor};border-color:${pinColor};box-shadow:0 3px 10px rgba(0,0,0,0.45)">
               ${content}
             </div>`;
}

// ── Инициализация ─────────────────────────────────────────────────────

let mapInitialization;

export function initMap() {
    mapInitialization ??= renderMap();
    return mapInitialization;
}

async function renderMap() {
    const container = document.getElementById('map-container');
    if (!container) return;

    const db = getDB();
    const clubs = db.clubs;
    const directory = document.getElementById('map-meetings');
    const list = document.getElementById('map-meeting-venues');
    list.innerHTML = VENUES.filter(venue => venue.eventOnly || venue.cityOnly).map(venue =>
        `<article data-meeting-city="${venue.city}">${buildPopup(venue, clubs, db)}</article>`
    ).join('');

    let map;
    initCityFilter(city => {
        list.querySelectorAll('[data-meeting-city]').forEach(item => {
            item.hidden = Boolean(city && item.dataset.meetingCity !== city);
        });
        directory.hidden = Boolean(city && !list.querySelector(`[data-meeting-city="${city}"]`));
        if (map) map.setCenter(CITY_VIEWS[city].slice(0, 2), CITY_VIEWS[city][2], { duration: 400 });
    });

    let maps;
    try {
        maps = await loadYmaps();
    } catch {
        container.classList.add('m-map-error');
        container.textContent = 'Интерактивная карта недоступна.';
        directory.open = true;
        return;
    }

    // Центр карты — Москва по умолчанию
    const city = document.querySelector('.m-map-city-btn.active').dataset.city;
    const [lat, lng, zoom] = CITY_VIEWS[city];
    map = new maps.Map('map-container', {
        center: [lat, lng],
        zoom,
        controls: ['zoomControl', 'geolocationControl'],
    }, {
        suppressMapOpenBlock: true,
        yandexMapDisablePoiInteractivity: true,
    });

    // Стилизация под тёмную тему
    map.panes.get('ground').getElement().style.filter = 'invert(1) hue-rotate(180deg) brightness(0.85) saturate(1.2)';

    // Добавляем маркеры
    VENUES.forEach(venue => {
        const venueClubs = venue.clubIds.map(id => clubs.find(c => c.id === id)).filter(Boolean);
        if (!venueClubs.length) return;

        const primaryClub = venueClubs[0];

        // Кастомный layout
        const PinLayout = maps.templateLayoutFactory.createClass(
            buildPlacemarkHtml(primaryClub, venue)
        );

        const placemark = new maps.Placemark(
            [venue.lat, venue.lng],
            {
                hintContent: venue.name,
                balloonContent: buildPopup(venue, clubs, db),
            },
            {
                iconLayout: PinLayout,
                iconShape: { type: 'Circle', coordinates: [19, 19], radius: 19 },
                iconOffset: [-19, -19],
                balloonPanelMaxMapArea: 0,
            }
        );

        map.geoObjects.add(placemark);
    });

}

// ── Фильтр по городам ─────────────────────────────────────────────────

const CITY_VIEWS = {
    '': [55.7522, 37.6156, 5],
    msk: [55.7697, 37.6220, 12],
    reading: [55.7562, 37.6170, 13],
    spb: [59.9288, 30.3413, 13],
    ekb: [56.8389, 60.5951, 13],
    bel: [44.8043, 20.4644, 13],
    evn: [40.1831, 44.5089, 14],
    ala: [43.2389, 76.8897, 11],
};

function initCityFilter(onSelect) {
    const btns = document.querySelectorAll('.m-map-city-btn');
    btns.forEach(btn => {
        btn.addEventListener('click', () => {
            btns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            onSelect(btn.dataset.city);
        });
    });
}
