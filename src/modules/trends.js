import { getDB } from '@db';
import { escapeHtml, normalizeTitle, pluralize } from './stats.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_LABEL = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
});
const DAY_FORMS = ['день', 'дня', 'дней'];
const MEETING_FORMS = ['встреча', 'встречи', 'встреч'];

const TRENDS = [
    {
        title: 'К востоку от Эдема',
        author: 'Джон Стейнбек',
        from: '2026-11-01',
        to: '2026-12-31',
        period: 'ноябрь и декабрь 2026 года',
        context: `<section class="m-trend-context">
            <h3>Что могло усилить интерес к Стейнбеку</h3>
            <dl>
                <div><dt>Новая экранизация</dt><dd>Осенью 2026 года вышел сериал Netflix. Экранизация могла напомнить читателям о романе. <a href="https://about.netflix.com/en/news/east-of-eden-adaptation-john-steinbeck-novel" target="_blank" rel="noopener noreferrer">О сериале <span aria-hidden="true">↗</span></a></dd></div>
                <div><dt>Темы для клубного разговора</dt><dd>Семейные сценарии, соперничество братьев и свобода выбора дают разные точки входа в разговор. Семейные сценарии появились и в анонсе «Ламы». <a href="https://t.me/lamabookclub/3548" target="_blank" rel="noopener noreferrer">Анонс «Ламы» <span aria-hidden="true">↗</span></a></dd></div>
            </dl>
        </section>`,
    },
    {
        title: 'Анна Каренина',
        author: 'Лев Толстой',
        from: '2026-12-01',
        to: '2026-12-31',
        period: 'декабрь 2026 года',
        strength: 'Слабый тренд',
        note: 'Два близких по дате анонса разных московских клубов дают предварительный сигнал.',
    },
];

function renderTrend(db, trend, today) {
    const titleKey = normalizeTitle(trend.title);
    const meetings = db.books
        .filter(book => !book.statsOnly && normalizeTitle(book.title) === titleKey)
        .map(book => {
            const dateKey = book.meetingDate?.split(' ')[0];
            const club = db.clubs.find(item => item.id === book.clubId);
            const city = db.cities.find(item => item.id === club?.cityId);
            return { book, club, city, dateKey, date: Date.parse(`${dateKey}T00:00:00Z`) };
        })
        .filter(({ club, dateKey, date }) => club && Number.isFinite(date) && dateKey >= trend.from && dateKey <= trend.to)
        .sort((a, b) => a.date - b.date);

    const first = meetings[0];
    const last = meetings[meetings.length - 1];
    const cover = meetings.find(({ book }) => book.coverUrl && !book.coverUrl.startsWith('data:'))?.book.coverUrl;
    const span = meetings.length ? (last.date - first.date) / DAY_MS : 0;
    const title = escapeHtml(trend.title);
    const meetingUnit = pluralize(meetings.length, MEETING_FORMS);
    const dayUnit = pluralize(span, DAY_FORMS);
    const overview = `<article class="m-trend-book">
        <div class="m-trend-art">
            <i class="ph ph-book" aria-hidden="true"></i>
            ${cover ? `<img class="m-trend-cover" src="${escapeHtml(cover)}" alt="Обложка книги «${title}»" referrerpolicy="no-referrer">` : ''}
        </div>
        <p class="m-trend-author">${escapeHtml(trend.author)}</p>
        <h3>${title}</h3>
        <p class="m-trend-summary">${meetings.length} ${meetingUnit} · ${span} ${dayUnit}</p>
        ${trend.strength ? `<strong class="m-trend-strength">${escapeHtml(trend.strength)}</strong>` : ''}
    </article>`;

    if (meetings.length === 0) {
        return { overview, details: `<section class="m-trend-card"><h3>${title}</h3><p>В этом периоде пока нет встреч по роману.</p></section>` };
    }

    const cities = new Set(meetings.map(({ city }) => city?.name).filter(Boolean)).size;

    const intervals = meetings.slice(1).map((meeting, index) => {
        const previous = meetings[index];
        const days = (meeting.date - previous.date) / DAY_MS;
        const interval = `${DATE_LABEL.format(previous.date)} → ${DATE_LABEL.format(meeting.date)}`;
        const unit = pluralize(days, DAY_FORMS);
        return `<li class="m-trend-gap" style="--days: ${Math.max(1, days)}" aria-label="${interval}, ${days} ${unit}">
            <strong>${days}</strong> ${unit}
        </li>`;
    }).join('');

    const rows = meetings.map(({ book, club, city, date, dateKey }) => {
        const upcoming = date >= today;
        return `<li class="m-trend-meeting${upcoming ? ' is-upcoming' : ''}">
            <time datetime="${dateKey}">${DATE_LABEL.format(date)}</time>
            <div>
                <strong>${escapeHtml(club.name)}</strong>
                <span>${escapeHtml(city?.name)}${book.meetingTime ? ` · ${escapeHtml(book.meetingTime)}` : ''}</span>
            </div>
            <span class="m-trend-status">${upcoming ? 'Предстоит' : 'Прошла'}</span>
        </li>`;
    }).join('');

    const details = `
        <article class="m-trend-card">
            <header class="m-trend-intro">
                <h3>${title}</h3>
                <span>${DATE_LABEL.format(first.date)} — ${DATE_LABEL.format(last.date)} · ${last.dateKey.slice(0, 4)}</span>
            </header>
            <dl class="m-trend-metrics">
                <div><dt>${meetingUnit}</dt><dd>${meetings.length}</dd></div>
                <div><dt>${pluralize(cities, ['город', 'города', 'городов'])}</dt><dd>${cities}</dd></div>
                <div><dt>${dayUnit} между первой и последней</dt><dd>${span}</dd></div>
            </dl>
            ${intervals ? `<section class="m-trend-intervals">
                <h4>Интервалы между встречами</h4>
                <ol class="m-trend-gap-bar">${intervals}</ol>
            </section>` : ''}
            <ol class="m-trend-timeline" aria-label="Календарь обсуждений">${rows}</ol>
            ${trend.note ? `<p class="m-trend-note">${escapeHtml(trend.note)}</p>` : ''}
            <p class="m-trend-caption">По встречам в базе за ${escapeHtml(trend.period)}. Интервалы рассчитаны по календарным датам обсуждений.</p>
        </article>`;
    return { overview, details };
}

export function initTrends() {
    const container = document.getElementById('trends-content');
    if (!container) return;
    const db = getDB();
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const trends = TRENDS.map(trend => renderTrend(db, trend, today));
    container.innerHTML = `
        <section class="m-trend-shelf" aria-label="Книги в трендах">${trends.map(trend => trend.overview).join('')}</section>
        ${trends.map(trend => trend.details).join('')}
        ${TRENDS.map(trend => trend.context || '').join('')}`;
    container.querySelectorAll('.m-trend-cover').forEach(image => {
        image.addEventListener('error', () => image.remove(), { once: true });
    });
}
