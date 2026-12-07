import { getDB } from '@db';
import { escapeHtml, normalizeTitle, pluralize } from './stats.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_LABEL = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
});
const DAY_FORMS = ['день', 'дня', 'дней'];

export function initTrends() {
    const container = document.getElementById('trends-content');
    if (!container) return;
    const db = getDB();
    const meetings = db.books
        .filter(book => normalizeTitle(book.title) === 'к востоку от эдема' && /^2026-(11|12)-\d{2}$/.test(book.meetingDate || ''))
        .map(book => {
            const club = db.clubs.find(item => item.id === book.clubId);
            const city = db.cities.find(item => item.id === club?.cityId);
            const date = Date.parse(`${book.meetingDate}T00:00:00Z`);
            return { book, club, city, date };
        })
        .filter(({ club, date }) => club && Number.isFinite(date))
        .sort((a, b) => a.date - b.date);

    if (meetings.length === 0) {
        container.textContent = 'В этом периоде пока нет встреч по роману.';
        return;
    }

    const first = meetings[0];
    const last = meetings[meetings.length - 1];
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

    const rows = meetings.map(({ book, club, city, date }) => {
        const upcoming = date >= today;
        return `<li class="m-trend-meeting${upcoming ? ' is-upcoming' : ''}">
            <time datetime="${book.meetingDate}">${DATE_LABEL.format(date)}</time>
            <div>
                <strong>${escapeHtml(club.name)}</strong>
                <span>${escapeHtml(city?.name)}${book.meetingTime ? ` · ${escapeHtml(book.meetingTime)}` : ''}</span>
            </div>
            <span class="m-trend-status">${upcoming ? 'Предстоит' : 'Прошла'}</span>
        </li>`;
    }).join('');

    container.innerHTML = `
        <article class="m-trend-card">
            <header class="m-trend-intro">
                <p>Джон Стейнбек</p>
                <h3>К востоку от Эдема</h3>
                <span>${DATE_LABEL.format(first.date)} — ${DATE_LABEL.format(last.date)}, 2026</span>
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
            <p class="m-trend-caption">По встречам в базе за ноябрь и декабрь 2026 года. Интервалы рассчитаны по календарным датам обсуждений.</p>
        </article>
        <section class="m-trend-context">
            <h3>Что могло усилить интерес</h3>
            <dl>
                <div><dt>Новая экранизация</dt><dd>Осенью 2026 года вышел сериал Netflix. Экранизация могла напомнить читателям о романе. <a href="https://about.netflix.com/en/news/east-of-eden-adaptation-john-steinbeck-novel" target="_blank" rel="noopener noreferrer">О сериале <span aria-hidden="true">↗</span></a></dd></div>
                <div><dt>Темы для клубного разговора</dt><dd>Семейные сценарии, соперничество братьев и свобода выбора дают разные точки входа в разговор. Семейные сценарии появились и в анонсе «Ламы». <a href="https://t.me/lamabookclub/3548" target="_blank" rel="noopener noreferrer">Анонс «Ламы» <span aria-hidden="true">↗</span></a></dd></div>
            </dl>
        </section>`;
}
