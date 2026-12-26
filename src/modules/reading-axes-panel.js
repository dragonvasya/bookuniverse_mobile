import { READING_AXES, readingStyleFit } from '../data/reading-axes.js';
import { CURRENT_CLUB_BOOK_LIMIT } from '../data/club-matching.js';
import { infoButton } from './map-info.js';
import '../reading-axes.css';

const decimal = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const axisValue = new Intl.NumberFormat('ru', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const position = value => 50 + Math.max(-5, Math.min(5, value)) * 10;
const prefix = (count, total) => count + ' из ' + total;

function axisRows(series, hasSpread = false, hideNumbers = false) {
    return `<ol class="reading-axis-list">${READING_AXES.map(({ title, low, middle, high }, index) => {
        const values = series.map(({ profile }) => profile.axes?.[index] ?? null);
        const deviation = hasSpread ? series[0].profile.spread[index] : 0;
        const hasMarks = values.some(value => value !== null);
        const start = deviation ? position(values[0] - deviation) : 0;
        const end = deviation ? position(values[0] + deviation) : 0;
        return `<li class="reading-axis">
            <div class="reading-axis-heading">
                <strong>${title}</strong>
                <span class="reading-axis-values"${hideNumbers ? ' hidden data-map-value' : ''}>${series.map(({ label, className }, j) =>
                    `<span class="${className}" aria-label="${label} ${values[j] === null ? 'нет оценки' : axisValue.format(values[j])}">${values[j] === null ? '—' : axisValue.format(values[j])}</span>`).join('')}</span>
            </div>
            <div class="reading-axis-track" aria-hidden="true">
                ${deviation ? `<span class="reading-axis-spread" style="--start:${start}%;--end:${end}%"></span>` : ''}
                ${hasMarks ? series.map(({ className }, j) => values[j] === null ? '' :
                    `<span class="reading-axis-mark ${className}" style="--at:${position(values[j])}%"></span>`).join('') : ''}
            </div>
            <div class="reading-axis-labels"><span>${low}</span><span>${middle}</span><span>${high}</span></div>
        </li>`;
    }).join('')}</ol>`;
}

export function bookReadingAxes(axes) {
    if (!axes) return '';
    return `<details class="reading-axes-panel reading-book-axes"><summary>Пять осей книги</summary>
        ${axisRows([{ label: 'Оценка книги', profile: { axes }, className: 'is-current' }])}
    </details>`;
}

export function personalReadingAxes(profile) {
    if (!profile.axes) return `<section class="thinking-panel reading-axes-panel">
        <h3>Литературный вкус</h3><p>Профиль появится, когда у книги с реакцией будут оценки по пяти осям.</p>
    </section>`;
    const hasSpread = profile.count > 1;
    return `<section class="thinking-panel reading-axes-panel" data-personal-reading-axes data-info-scope>
        <div class="thinking-info-row"><h3>Литературный вкус</h3>${infoButton('taste-info', 'Как читать шкалы вкуса')}</div>
        <p class="thinking-explanation" id="taste-info" hidden>В расчёте — ${prefix(profile.count, profile.total)} книг с реакциями. Точка показывает среднюю оценку, полоса — разброс. Чем шире разброс, тем разнообразнее ваш вкус.</p>
        ${axisRows([{ label: 'Ваш результат', profile, className: 'is-current' }], hasSpread, true)}
        ${hasSpread ? `<div class="reading-breadth" hidden data-map-value><strong>Широта вкуса</strong><span>${decimal.format(profile.breadth)} из 100</span></div>` :
            '<p class="reading-axis-note" hidden data-map-value>Широта вкуса появится, когда в расчёте будет хотя бы две книги.</p>'}
    </section>`;
}

export function clubReadingAxes(profile, taste) {
    if (!profile?.historical.axes) return `<section class="reading-axes-panel reading-axes-club" data-club-reading-axes>
        <h3>Литературный характер клуба</h3><p class="reading-axis-note">Пока нет оценок по пяти осям для обсуждённых книг.</p>
    </section>`;
    const { historical, current } = profile;
    const series = [
        { label: 'Исторический', profile: historical, className: 'is-history' },
        { label: 'Актуальный', profile: current, className: 'is-current' },
    ];
    return `<section class="reading-axes-panel reading-axes-club" data-club-reading-axes>
        <div class="reading-axes-title"><h3>Литературный характер клуба</h3></div>
        <div class="reading-club-periods">${series.map(({ label, profile: period, className }) => {
            const fit = readingStyleFit(taste, period);
            return `<div class="${className}"><strong>${label}</strong>
                <small>${prefix(period.count, period.total)} книг</small>
                ${fit === null ? '' : `<span>${decimal.format(fit)}% совместимости</span>`}
            </div>`;
        }).join('')}</div>
        ${axisRows(series)}
        <p class="reading-axis-note">История охватывает все обсуждения. Актуальный профиль берёт до ${CURRENT_CLUB_BOOK_LIMIT} последних книг, для которых известен период обсуждения. В расчёт входят книги с оценками.</p>
    </section>`;
}
