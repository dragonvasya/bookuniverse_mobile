import { getDB } from '@db';
import { escapeHtml, normalizeTitle, pluralize } from './stats.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_LABEL = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
});
const MONTH_LABEL = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });
const DAY_FORMS = ['день', 'дня', 'дней'];
const MEETING_FORMS = ['встреча', 'встречи', 'встреч'];

const TRENDS = [
    {
        title: 'К востоку от Эдема',
        author: 'Джон Стейнбек',
        from: '2026-11-01',
        to: '2026-12-31',
        context: `<section class="m-trend-context">
            <h4>Драйверы</h4>
            <dl>
                <div><dt>Новая экранизация</dt><dd>Осенью 2026 года вышел сериал Netflix. Экранизация могла напомнить читателям о романе. <a href="https://about.netflix.com/en/news/east-of-eden-adaptation-john-steinbeck-novel" target="_blank" rel="noopener noreferrer">О сериале <span aria-hidden="true">↗</span></a></dd></div>
                <div><dt>Темы для клубного разговора</dt><dd>Семейные сценарии, соперничество братьев и свобода выбора дают разные точки входа в разговор. Семейные сценарии появились и в анонсе «Ламы». <a href="https://t.me/lamabookclub/3548" target="_blank" rel="noopener noreferrer">Анонс «Ламы» <span aria-hidden="true">↗</span></a></dd></div>
            </dl>
        </section>`,
    },
    {
        title: 'Анна Каренина',
        author: 'Лев Толстой',
        from: '2026-10-01',
        to: '2026-12-31',
        strength: 'Слабый тренд',
        context: `<section class="m-trend-context">
            <h4>Драйверы</h4>
            <dl>
                <div><dt>Возвращение к классике</dt><dd>«В ожидании Кафки» включил роман в полугодовой план в рамках эксперимента с классической литературой. <a href="https://list.tg/channel/waiting_for_kafka" target="_blank" rel="noopener noreferrer">План клуба <span aria-hidden="true">↗</span></a></dd></div>
                <div><dt>Интерес к экранизациям</dt><dd>«Книжный джем» совместил чтение фрагментов романа с просмотром экранизаций. Кино могло стать поводом вернуться к книге. <a href="https://morepost.ru/moscow/event/knizhnyi-dzhem-rasshirennyi-format-78963" target="_blank" rel="noopener noreferrer">Анонс встречи <span aria-hidden="true">↗</span></a></dd></div>
            </dl>
        </section>`,
    },
    {
        title: 'Трудно быть богом',
        author: 'Аркадий и Борис Стругацкие',
        from: '2026-09-03',
        to: '2026-12-31',
        expected: true,
        additionalMeetings: [
            {
                clubName: 'Литературный клуб «БеседКа»',
                cityName: 'Йошкар-Ола',
                dateKey: '2026-10-24',
                meetingTime: '12:00',
                location: 'Национальная библиотека имени С. Г. Чавайна',
                sourceUrl: 'https://nbmariel.ru/literaturnyj-klub-besedka-bratya-strugaczkie-trudno-byt-bogom-2/',
            },
            {
                clubName: 'UNryal Readers',
                cityName: 'Москва',
                dateKey: '2026-11-25',
                sourceUrl: 'https://www.korpandco.ru/article/299802',
            },
            {
                clubName: 'Библиоклуб 217',
                cityName: 'Москва',
                dateKey: '2026-11-26',
                meetingTime: '19:00',
                location: 'Библиотека № 217, ул. Довженко, 6',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://gudeli.ru/moscow/events/trudno-byt-bogom-m-72/',
            },
            {
                clubName: 'Книжный клуб «Повелитель книг»',
                cityName: 'Уфа',
                dateKey: '2026-12-14',
                meetingTime: '19:00',
                location: '«Квартирник», ул. Пушкина, 40, 3-й этаж',
                sourceUrl: 'https://t.me/ufa_bookclub/476',
                registerUrl: 'https://t.me/pe_peppery',
            },
        ],
        context: `<section class="m-trend-context">
            <h4>Драйверы</h4>
            <dl>
                <div><dt>Новая экранизация</dt><dd>Сериал вышел 3 сентября на Wink, а 7 декабря начался показ на НТВ. Телепремьера может привести к новым обсуждениям повести. <a href="https://wink.ru/series/trudno-byt-bogom-year-2026" target="_blank" rel="noopener noreferrer">Wink <span aria-hidden="true">↗</span></a> · <a href="https://www.ntv.ru/novosti/3025158" target="_blank" rel="noopener noreferrer">НТВ <span aria-hidden="true">↗</span></a></dd></div>
                <div><dt>Книга и сериал</dt><dd>В UNryal Readers сравнивали повесть с новой экранизацией. На 4 декабря в программе non/fictio№27 стояла дискуссия АСТ о переносе повести на экран. <a href="https://moscowbookfair.ru/programma-nonfiction27/?zoneID=2103" target="_blank" rel="noopener noreferrer">Программа ярмарки <span aria-hidden="true">↗</span></a></dd></div>
            </dl>
        </section>`,
    },
];

function getTrendMeetings(db, trend) {
    const titleKey = normalizeTitle(trend.title);
    const catalogMeetings = db.books
        .filter(book => !book.statsOnly && !book.eventOnly && normalizeTitle(book.title) === titleKey)
        .map(book => {
            const club = db.clubs.find(item => item.id === book.clubId);
            const city = db.cities.find(item => item.id === club?.cityId);
            return {
                book,
                clubName: club?.name,
                cityName: city?.name,
                dateKey: book.meetingDate?.split(' ')[0],
                meetingTime: book.meetingTime,
                location: trend.expected ? book.location : '',
                registerUrl: trend.expected ? book.registerUrl : '',
            };
        });
    const additionalMeetings = (trend.additionalMeetings || []).filter(meeting =>
        !catalogMeetings.some(({ clubName, dateKey }) => clubName === meeting.clubName && dateKey === meeting.dateKey));

    return [...catalogMeetings, ...additionalMeetings]
        .map(meeting => ({ ...meeting, date: Date.parse(`${meeting.dateKey}T00:00:00Z`) }))
        .filter(({ clubName, dateKey, date }) => clubName && Number.isFinite(date) && dateKey >= trend.from && dateKey <= trend.to)
        .sort((a, b) => a.date - b.date);
}

function formatTrendPeriod(start, end) {
    const first = new Date(start);
    const last = new Date(end);
    const firstMonth = MONTH_LABEL.format(first);
    const lastMonth = MONTH_LABEL.format(last);
    const firstYear = first.getUTCFullYear();
    const lastYear = last.getUTCFullYear();
    if (firstYear !== lastYear) return `${firstMonth} ${firstYear} — ${lastMonth} ${lastYear}`;
    if (firstMonth !== lastMonth) return `${firstMonth} — ${lastMonth} ${lastYear}`;
    return `${lastMonth} ${lastYear}`;
}

function renderTrend(trend, meetings, today) {
    const period = formatTrendPeriod(meetings[0]?.dateKey ?? trend.from, meetings.at(-1)?.dateKey ?? trend.to);
    const cover = meetings.find(({ book }) => book?.coverUrl && !book.coverUrl.startsWith('data:'))?.book.coverUrl;
    const title = escapeHtml(trend.title);
    const strength = trend.expected ? 'Ожидаемый тренд' : trend.strength;
    const meetingUnit = pluralize(meetings.length, MEETING_FORMS);
    const gaps = meetings.slice(1).map((meeting, index) => {
        const previous = meetings[index];
        const days = (meeting.date - previous.date) / DAY_MS;
        const dates = `${DATE_LABEL.format(previous.date)} → ${DATE_LABEL.format(meeting.date)}`;
        return { days, dates };
    });
    let summary = meetings.length ? `${meetings.length} ${meetingUnit}` : 'В этом периоде пока нет встреч.';
    if (gaps.length) {
        const span = (meetings.at(-1).date - meetings[0].date) / DAY_MS;
        const days = gaps.map(gap => gap.days);
        const shortest = Math.min(...days);
        const longest = Math.max(...days);
        summary += ` за ${span} ${pluralize(span, DAY_FORMS)}`;
        if (shortest !== longest) {
            const longestUnit = pluralize(longest, ['дня', 'дней', 'дней']);
            const intervalIntro = trend.expected ? 'Между встречами по календарю —' : 'Между встречами прошло';
            summary += `. ${intervalIntro} от ${shortest} до ${longest} ${longestUnit}.`;
        }
    }

    const intervals = gaps.map(({ days, dates }) => {
        const label = `${dates}, ${days} ${pluralize(days, DAY_FORMS)}`;
        return `<li class="m-trend-gap" style="--days: ${Math.max(1, days)}" aria-label="${label}" title="${label}">${days}</li>`;
    }).join('');

    const rows = meetings.map(({ clubName, cityName, date, dateKey, meetingTime, location, pastStatus, sourceUrl, registerUrl }) => {
        const upcoming = date >= today;
        const links = [
            sourceUrl && `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Источник</a>`,
            upcoming && registerUrl && `<a href="${escapeHtml(registerUrl)}" target="_blank" rel="noopener noreferrer">Записаться</a>`,
        ].filter(Boolean).join('');
        return `<li class="m-trend-meeting${upcoming ? ' is-upcoming' : ''}">
            <strong>${escapeHtml(clubName)}</strong>
            <div class="m-trend-meeting-meta">
                <time datetime="${dateKey}">${DATE_LABEL.format(date)}</time>
                <span class="m-trend-status">${upcoming ? 'Предстоит' : escapeHtml(pastStatus || 'Прошла')}</span>
            </div>
            <span>${[cityName, meetingTime].filter(Boolean).map(escapeHtml).join(' · ')}</span>
            ${location ? `<span>${escapeHtml(location)}</span>` : ''}
            ${links ? `<div class="m-trend-meeting-links">${links}</div>` : ''}
        </li>`;
    }).join('');

    return `
        <article class="m-trend-book">
            <div class="m-trend-art">
                <i class="ph ph-book" aria-hidden="true"></i>
                ${cover ? `<img class="m-trend-cover" src="${escapeHtml(cover)}" alt="Обложка книги «${title}»" referrerpolicy="no-referrer">` : ''}
            </div>
            <p class="m-trend-author">${escapeHtml(trend.author)}</p>
            <h3>${title}</h3>
            <p class="m-trend-period">${period}</p>
            <p class="m-trend-summary">${summary}</p>
            ${strength ? `<strong class="m-trend-strength">${escapeHtml(strength)}</strong>` : ''}
            ${rows ? `<details class="m-trend-clubs">
                <summary>Клубы и даты <i class="ph ph-caret-down" aria-hidden="true"></i></summary>
                <ol class="m-trend-timeline" aria-label="Календарь обсуждений">${rows}</ol>
            </details>` : ''}
            ${intervals ? `<section class="m-trend-intervals">
                <h4>Дни между встречами</h4>
                <ol class="m-trend-gap-bar">${intervals}</ol>
            </section>` : ''}
            ${trend.context || ''}
        </article>`;
}

export function initTrends() {
    const trendingBooks = new Set();
    const container = document.getElementById('trends-content');
    if (!container) return trendingBooks;
    const db = getDB();
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    container.innerHTML = TRENDS.map(trend => {
        const meetings = getTrendMeetings(db, trend);
        for (const { book } of meetings) {
            if (book) trendingBooks.add(book);
        }
        return renderTrend(trend, meetings, today);
    }).join('');
    container.querySelectorAll('.m-trend-cover').forEach(image => {
        image.addEventListener('error', () => image.remove(), { once: true });
    });
    return trendingBooks;
}
