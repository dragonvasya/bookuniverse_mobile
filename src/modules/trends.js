import { getDB } from '@db';
import { escapeHtml, normalizeTitle, pluralize } from './stats.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_LABEL = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
});
const DAY_FORMS = ['день', 'дня', 'дней'];

const TRENDS = [
    {
        title: 'К востоку от Эдема',
        author: 'Джон Стейнбек',
        from: '2026-11-01',
        to: '2026-12-31',
        period: 'ноябрь и декабрь 2026 года',
        context: `<section class="m-trend-context">
            <h3>Что могло усилить интерес</h3>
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

function renderTrend(db, trend) {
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

    if (meetings.length === 0) {
        return '<p>В этом периоде пока нет встреч по роману.</p>';
    }

    const first = meetings[0];
    const last = meetings[meetings.length - 1];
    const cover = meetings.find(({ book }) => book.coverUrl && !book.coverUrl.startsWith('data:'))?.book.coverUrl;
    const span = (last.date - first.date) / DAY_MS;
    const cities = new Set(meetings.map(({ city }) => city?.name).filter(Boolean)).size;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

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

    return `
        <article class="m-trend-card">
            <header class="m-trend-intro">
                <div>
                    <p>${escapeHtml(trend.author)}</p>
                    <h3>${escapeHtml(trend.title)}</h3>
                    <span>${DATE_LABEL.format(first.date)} — ${DATE_LABEL.format(last.date)} · ${last.dateKey.slice(0, 4)}</span>
                    ${trend.strength ? `<strong class="m-trend-strength">${escapeHtml(trend.strength)}</strong>` : ''}
                </div>
                ${cover ? `<img class="m-trend-cover" src="${escapeHtml(cover)}" alt="Обложка книги «${escapeHtml(trend.title)}»" referrerpolicy="no-referrer">` : ''}
            </header>
            <dl class="m-trend-metrics">
                <div><dt>${pluralize(meetings.length, ['встреча', 'встречи', 'встреч'])}</dt><dd>${meetings.length}</dd></div>
                <div><dt>${pluralize(cities, ['город', 'города', 'городов'])}</dt><dd>${cities}</dd></div>
                <div><dt>${pluralize(span, DAY_FORMS)} между первой и последней</dt><dd>${span}</dd></div>
            </dl>
            ${intervals ? `<section class="m-trend-intervals">
                <h4>Интервалы между встречами</h4>
                <ol class="m-trend-gap-bar">${intervals}</ol>
            </section>` : ''}
            <ol class="m-trend-timeline" aria-label="Календарь обсуждений">${rows}</ol>
            ${trend.note ? `<p class="m-trend-note">${escapeHtml(trend.note)}</p>` : ''}
            <p class="m-trend-caption">По встречам в базе за ${escapeHtml(trend.period)}. Интервалы рассчитаны по календарным датам обсуждений.</p>
        </article>
        ${trend.context || ''}`;
}

export function initTrends() {
    const container = document.getElementById('trends-content');
    if (!container) return;
    const db = getDB();
    const options = TRENDS.map((trend, index) =>
        `<button type="button" data-trend="${index}" aria-pressed="${index === 0}" aria-controls="trend-view">${escapeHtml(trend.title)}</button>`
    ).join('');
    container.innerHTML = `
        <div class="m-trend-choices" role="group" aria-label="Выбор романа">${options}</div>
        <div class="m-trend-view" id="trend-view"></div>`;

    const view = container.querySelector('#trend-view');
    const buttons = container.querySelectorAll('[data-trend]');
    function selectTrend(index) {
        view.innerHTML = renderTrend(db, TRENDS[index]);
        buttons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.trend) === index)));
        const image = view.querySelector('.m-trend-cover');
        image?.addEventListener('error', () => image.remove(), { once: true });
    }

    container.addEventListener('click', event => {
        const button = event.target.closest('[data-trend]');
        if (button?.getAttribute('aria-pressed') === 'false') selectTrend(Number(button.dataset.trend));
    });
    selectTrend(0);
}
