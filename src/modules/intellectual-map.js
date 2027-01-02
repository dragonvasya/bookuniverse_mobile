import { msuMap } from '../data/msu-map.js';
import { professionals } from '../data/professionals.js';
import { lebedev } from '../data/lebedev.js';
import { glukhovsky } from '../data/glukhovsky.js';
import { cooper } from '../data/cooper.js';
import { jackman } from '../data/jackman.js';
import { vodianova } from '../data/vodianova.js';
import { yarovitsyna } from '../data/yarovitsyna.js';
import { eyeButton, mapVisibility } from './map-visibility.js';
import { mapTour } from './map-tour.js';
import { keanu } from '../data/keanu.js';
import { compareMaps } from '../data/map-comparison.js';
import { getDB } from '@db';
import { isBookDiscussion, normalizeTitle } from '../data/reading-rankings.js';
import {
    MIN_BOOKS, REACTIONS, THEMES, LEGACY_DISCUSSION, cleanDraft, decodeShelf, encodeShelf, exampleBooks,
    makePublicShelf, mapReadingQueue, ratedBooks, reactionDetails, reactionWeight, needsReaction,
    nextReads, recommendationPool, constellationGroups, themeGroups,
} from '../data/intellectual-map.js';
import { bookKey, openBookLibrary } from '../data/book-library.js';
import { bookThemeScores, rankedThemes } from '../data/book-themes.js';
import { sharedAnnotation } from '../services/book-annotations.js';
import { clubReadingProfiles, rankClubProfiles } from '../data/club-matching.js';
import { summarizeReadingAxes } from '../data/reading-axes.js';
import { bookReadingAxes, personalReadingAxes } from './reading-axes-panel.js';
import { drawConstellation, drawMapThumbnail, downloadBlob, downloadPoster } from './constellation.js';
import { figureName } from '../data/constellation-patterns.js';
import { plannedBooks, readingSnapshot, reorderForecast } from '../data/map-forecast.js';
import { infoButton, initMapInfo, setMapInfo } from './map-info.js';
import { getAccountId, getBookKey, getProfile, getSelectedClub, selectCatalogClub, setBookStatus, openBookStatusPicker, openReadingOrder } from './profile.js';
import { syncMapBooks } from '../services/supabase.js';
import { mapStorageKey, loadMap, queueChanges, mergeMap, missingBooks } from '../services/map-sync.js';
import '../intellectual-map.css';

const PUBLIC_PREFIX = '#shelf=';
const esc = (value = '') => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const checked = value => value ? ' checked' : '';
const disabled = value => value ? ' disabled' : '';
const icon = name => `<i class="ph ph-${name}" aria-hidden="true"></i>`;
const formatThemeShare = new Intl.NumberFormat('ru', { style: 'percent', maximumFractionDigits: 1 }).format;
const formatContribution = new Intl.NumberFormat('ru', { maximumFractionDigits: 3 }).format;
const PREVIEW_THEMES = 6;
const bookMeta = book => [book.author && esc(book.author), THEMES[book.theme]?.name].filter(Boolean).join(' · ');
const scoredBooks = (books, axesFor) => books.filter(book => reactionWeight(book) && (book.theme || axesFor(book)));

export function isIntellectualMapLink() {
    return ['#thinking', '#thinking-start'].includes(location.hash) || location.hash.startsWith(PUBLIC_PREFIX);
}

function enrichDraft(draft, library) {
    return cleanDraft({ ...draft, books: draft.books.map(book => {
        const annotation = library.lookup(book);
        if (Object.keys(book.tags).length && !annotation?.reviewed) return book;
        const author = book.author || annotation?.author || '';
        return { ...book, author, tags: annotation?.tags ?? {}, theme: annotation?.tags ? '' : book.theme };
    }) });
}

function catalogBooks(library) {
    const books = new Map(library.list().map(book => [bookKey(book), book]));
    for (const book of getDB().books) {
        if (!book.author || !book.title || !isBookDiscussion(book)) continue;
        const key = bookKey(book);
        if (!books.has(key)) books.set(key, { title: book.title, author: book.author });
    }
    return [...books.values()];
}

function readQueue(draft, library) {
    return mapReadingQueue(draft.books, getProfile().books, library);
}

function selectedClub() {
    const clubId = getSelectedClub()?.clubId;
    return getDB().clubs.find(club => club.id === clubId && !club.tickerOnly);
}

function clubStep() {
    const current = selectedClub();
    const hasCustomClub = !current && Boolean(getSelectedClub());
    const { clubs, books } = getDB();
    const withBooks = new Set(books.filter(isBookDiscussion).map(book => book.clubId));
    const options = clubs.filter(club => !club.tickerOnly && withBooks.has(club.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return `<div class="thinking-flow">
        ${topHeading(current || hasCustomClub ? 'Мой книжный клуб' : 'У вас есть книжный клуб?', 'Откройте список клуба, отметьте прочитанное и поставьте реакции на книги.')}
        <section class="thinking-panel thinking-club-step">
            ${current ? `<h3>${esc(current.name)}</h3>
                <button type="button" class="thinking-primary" data-action="club-books" data-club-id="${esc(current.id)}">${icon('books')} Книги клуба</button>` :
                hasCustomClub ? '<p>Для вашего клуба пока нет списка книг в каталоге.</p>' :
                `<label for="thinking-club-select">Мой книжный клуб</label>
                <select id="thinking-club-select"><option value="">Выберите клуб</option>
                    ${options.map(club => `<option value="${esc(club.id)}">${esc(club.name)}</option>`).join('')}
                </select>
                <button type="button" class="thinking-primary" data-action="choose-club" disabled>${icon('books')} Открыть книги клуба</button>`}
            <button type="button" class="thinking-quiet" data-action="skip-club">${current || hasCustomClub ? 'Продолжить к книгам' : 'Пропустить'}</button>
            <p class="thinking-feedback" data-club-feedback role="status"></p>
        </section>
        ${readerLinks}
    </div>`;
}

function reactionOptions(value) {
    const legacy = value === LEGACY_DISCUSSION
        ? `<option value="${LEGACY_DISCUSSION}" selected>${reactionDetails(value).label}</option>` : '';
    return '<option value="">Реакция не выбрана</option>' + legacy + Object.entries(REACTIONS).map(([key, reaction]) =>
        `<option value="${key}"${key === value ? ' selected' : ''}>${reaction.icon} ${reaction.label}</option>`).join('');
}

function bookCount(n) {
    const last = n % 10;
    const teens = n % 100 >= 11 && n % 100 <= 14;
    return `${n} ${!teens && last === 1 ? 'книга' : !teens && last >= 2 && last <= 4 ? 'книги' : 'книг'}`;
}

function legend(books) {
    return constellationGroups(books).slice(0, PREVIEW_THEMES).map(({ name, color }) =>
        `<li style="--star-color:${color}"><span class="thinking-dot"></span>${name}</li>`).join('');
}

function starChart(books, count = books.length, plans = null) {
    return `<figure class="thinking-chart">
        ${plans ? `<div class="thinking-forecast">
            <div class="thinking-forecast-range">
                <button type="button" data-step="0" aria-pressed="true">Было</button>
                <input type="range" min="0" max="${plans.length || 1}" step="1" value="0" aria-label="Добавить книги из планов в прогноз" aria-valuetext="Текущая карта" ${disabled(!plans.length)}>
                <button type="button" data-step="${plans.length}" aria-pressed="false" ${disabled(!plans.length)}>Стало</button>
            </div>
            <div class="thinking-forecast-key"><span aria-hidden="true">✦</span><output>${plans.length ? 'Каждый шаг добавляет книгу из планов.' : 'Для прогноза добавьте книги на полку «В планах».'}</output>
                ${plans.length > 1 ? '<button type="button" data-reading-order aria-expanded="false" aria-controls="reading-order-slot">Порядок чтения</button>' : ''}</div>
            <div class="thinking-live-changes" data-live-changes aria-live="polite" aria-atomic="true"></div>
        </div>` : ''}
        <div data-info-scope>
        <div class="thinking-polar" data-polar hidden aria-live="polite" aria-atomic="true">
            <button type="button" data-polar-book>
                <span aria-hidden="true">✴</span>
                <span><small>Полярная звезда</small><strong></strong></span>
            </button>
            <button type="button" class="sky-bookmark" data-polar-mark></button>
            ${infoButton('map-guide', 'Как читать карту')}
        </div>
            <div class="thinking-explanation" id="map-guide" hidden>
                <button type="button" class="thinking-quiet" data-replay-tour>Показать подсказку ещё раз</button>
                <p>Полярная звезда — книга с наибольшей суммой размеров видимых звёзд. Учитываем вашу реакцию, вклад в каждую тему и глубину созвездия. Золотые лучи отмечают самую заметную звезду этой книги. Нажмите на название книги, чтобы увидеть её связи.</p>
                <p>Каждый луч розы ветров указывает на тему. Чем больше её доля, тем длиннее луч и ближе звёзды. При изменении планов направления сохраняются.</p>
                <p data-map-basics>В основе карты — ${bookCount(count)}. На карте видны темы с долей от 5%. Чем больше вклад книги в тему, тем крупнее её звезда. Одна книга может появиться в нескольких созвездиях. Чем ближе созвездие, тем больше доля темы. Размер самого рисунка зависит от фигуры. Щёлкните по названию или коснитесь его повторно, чтобы открыть список книг.</p>
            </div>
        </div>
        <figcaption class="thinking-star-detail" id="thinking-star-detail" aria-live="polite" data-info-scope hidden></figcaption>
        <div class="thinking-stage">
            <div class="thinking-sky" data-chart aria-label="Книги на карте в виде звёзд"></div>
            <div class="sky-tour" hidden>
                <div role="status" aria-atomic="true"></div>
                <button type="button" class="thinking-primary">Поехали</button>
            </div>
        </div>
    </figure>`;
}

function calculationWindow(books, taste, scoring) {
    return `<button type="button" class="thinking-calculation-link" aria-haspopup="dialog" data-open-calculation>Как мы считали</button>
    <dialog class="thinking-calculation" aria-labelledby="calculation-title">
      <header><h2 id="calculation-title">Как мы считали</h2>
        <button type="button" class="thinking-icon-btn" aria-label="Закрыть" data-close-calculation autofocus>${icon('x')}</button>
      </header>
      <div class="thinking-calculation-body">
        ${calculationBody(books, taste, scoring)}
      </div>
    </dialog>`;
}

function calculationBody(books, taste, scoring) {
    const groups = themeGroups(books);
    const forecast = books.some(book => book.planned);
    const scored = books.filter(book => book.story);
    const maximum = scoring?.maximum ?? 5;
    return `
        ${scored.length ? `<section class="thinking-panel">
            <h3>${scoring?.equal ? 'Вес материалов' : 'Значимость книг · ' + scored.reduce((sum, book) => sum + reactionWeight(book), 0) + ' баллов'}</h3>
            <p>Это редакционные веса для расчёта карты. ${esc(scoring?.explanation ?? 'Особо значимые книги получили по 5 баллов, остальные — по 2.')}</p>
            <ol class="thinking-editorial-scores">${scored.map(book =>
                `<li><span>${esc(book.title)}</span><strong>${scoring?.equal ? '1 балл' : reactionWeight(book) + ' / ' + maximum}</strong></li>`
            ).join('')}</ol>
        </section>` : ''}
        ${forecast ? '<p class="thinking-forecast-note">Прогноз. Для книг из планов взят вес «Читал». Их настоящие реакции появятся после чтения.</p>' : ''}
        ${personalReadingAxes(taste)}
        ${groups.length ? `<section class="thinking-panel">
        <h3>Вклад книг в темы</h3>
        <p>Вес каждой книги распределяется между её темами. Мы складываем баллы по каждой теме и делим на сумму баллов всех тем. На карте видны созвездия с долей от 5%.${forecast ? ' Для книг из планов также показаны небольшие темы, если иначе у книги не было бы звезды.' : ''} Здесь можно раскрыть любую тему.</p>
        <div class="thinking-theme-list" aria-label="Созвездия и связанные книги">
            ${groups.map((group, index) => `<div class="thinking-theme-row" data-info-scope style="--star-color:${group.color}">
              <details data-constellation-group="${esc(group.name)}">
                <summary><span class="thinking-dot"></span><strong>${group.name}</strong><span>${formatThemeShare(group.share)}</span></summary>
                <div hidden class="thinking-explanation" data-theme-info id="theme-info-${index}">
                    <p>Фигура созвездия — «${figureName(group.name)}». По мере того как появляются новые звёзды, между ними проступает узор.</p>
                    <p>На тему «${group.name}» приходится <strong>${formatThemeShare(group.share)}</strong> от общего веса всех тем. В этом созвездии — ${bookCount(group.books.length)}.</p>
                    <p>Самый большой вклад у книги «${esc(group.books[0].book.title)}». Рядом с каждой книгой указаны её баллы и доля в этом созвездии.</p>
                </div>
                <ul>${group.books.map(entry => `<li>
                    <button type="button" data-constellation-book="${esc(entry.key)}" data-constellation-theme="${esc(group.name)}" aria-pressed="false">
                        <span>${esc(entry.book.title)}<small>${esc(entry.book.author)}${entry.book.planned ? ' · в планах' : ''}${entry.visible ? '' : ' · дополнительная связь'}</small></span>
                        <span><strong>${formatContribution(entry.contribution)}</strong><small>${formatThemeShare(entry.themeShare)} темы</small></span>
                    </button>
                </li>`).join('')}</ul>
              </details>
              ${infoButton('theme-info-' + index, `Вклад книг в тему «${group.name}»`)}
            </div>`).join('')}
        </div>
        </section>` : ''}`;
}

function topHeading(title, description, extra = '') {
    return `<header class="thinking-section-head">
        <div><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div>${extra}
    </header>`;
}

function landing(books, clubStepDone) {
    const description = books.length ? 'Книги из «Прочитано» без вашей оценки учитываются с реакцией «Читал». Её можно изменить.' :
        'Добавьте книги, которые повлияли на ваши взгляды и решения. Из них мы соберём созвездия и подберём клубы.';
    return `<div class="thinking-landing">
        <div class="thinking-intro">
            <p class="thinking-brand">Авиарежим · Интеллектуальные биографии</p>
            <h2>Из чего состоит<br>ваше мышление?</h2>
            <p class="thinking-lede">${description}</p>
            <button type="button" class="thinking-primary" data-action="start">${clubStepDone ?
                'Продолжить карту' : 'Собрать свою интеллектуальную карту'} ${icon('arrow-right')}</button>
            ${readerLinks}
        </div>
        <figure class="thinking-preview">
            <div class="thinking-sky" data-preview aria-label="Пример карты из девяти книг"></div>
            <figcaption><span>Фрагмент интеллектуальной карты</span><ul class="thinking-legend">${legend(exampleBooks)}</ul></figcaption>
        </figure>
    </div>`;
}

function editForm(book) {
    return `<form id="thinking-book-form" class="thinking-book-form">
        <div class="thinking-fields">
            <div class="thinking-match-field">
                <label for="thinking-book-title">Название</label>
                <input id="thinking-book-title" name="title" placeholder="Найдите книгу или введите название" autocomplete="off" maxlength="120" value="${esc(book?.title)}" required>
                <div id="thinking-suggestions" class="thinking-suggestions" hidden></div>
            </div>
            <div><label for="thinking-book-author">Автор <span>Нужен для авторазметки</span></label><input id="thinking-book-author" name="author" placeholder="Имя автора" maxlength="90" value="${esc(book?.author)}"></div>
            <div><label for="thinking-book-reaction">Реакция</label><select id="thinking-book-reaction" name="reaction">${reactionOptions(book?.reaction)}</select></div>
        </div>
        <label for="thinking-book-note">Что изменила эта книга? <span>По желанию</span></label>
        <textarea id="thinking-book-note" name="note" rows="2" maxlength="220" placeholder="Например, научила замечать, как я принимаю решения">${esc(book?.note)}</textarea>
        <div class="thinking-actions">
            <button class="thinking-secondary" type="submit">${icon(book ? 'check' : 'plus')} ${book ? 'Сохранить книгу' : 'Добавить книгу'}</button>
            ${book ? '<button class="thinking-quiet" type="button" data-action="cancel">Отмена</button>' : ''}
        </div>
        <p class="thinking-feedback" id="thinking-form-feedback" role="status"></p>
    </form>`;
}

function queueContent(books, draft, inProgress, axesFor) {
    const visibility = mapVisibility(localStorage, getAccountId());
    const done = scoredBooks(visibility.visible(books), axesFor).length;
    const pending = books.filter(needsReaction).length;
    const hasUnconfirmedDiscussion = books.some(book => book.reaction === LEGACY_DISCUSSION);
    const planned = books.filter(book => reactionDetails(book.reaction)?.readingStatus === 'want').length;
    const savedKeys = new Set(draft.books.map(bookKey));
    return `<div class="thinking-info-row"><h3>Реакции на книги</h3>${infoButton('queue-info', 'Как реакции влияют на карту')}</div>
        <div id="queue-info" class="thinking-explanation" hidden>
            <p>В расчёте — ${bookCount(done)}. Без уточнённой реакции — ${pending}. В планах — ${planned}.</p>
            <p>По умолчанию книги из «Прочитано» получают реакцию «Читал». ${Object.values(REACTIONS).filter(r => r.weight).map(r => '«' + r.label + '» ×' + r.weight).join(', ')}. Планы в расчёт не входят.</p>
        </div>
        ${pending ? '<p class="thinking-muted">Уточните реакции на книги. Прочитанные книги из профиля появляются здесь автоматически.</p>' : ''}
        ${hasUnconfirmedDiscussion ? '<p class="thinking-muted">Для прежних реакций «Хочу обсудить» подтвердите, прочитана ли книга. До уточнения они исключены из расчёта.</p>' : ''}
        ${planned ? '<p class="thinking-muted">Книги из планов можно оценить после чтения.</p>' : ''}
        ${books.length ? `<ol>${books.map((book, index) => {
            const reaction = reactionDetails(book.reaction);
            const label = reaction ? reaction.icon + ' ' + reaction.label : 'Реакция не выбрана';
            const hasAxes = Boolean(axesFor(book));
            const needsAnalysis = reactionWeight(book) > 0 && (!book.theme || !hasAxes);
            return `<li>
                <span class="thinking-dot" style="--star-color:${THEMES[book.theme]?.color ?? '#9ba8c7'}"></span>
                <div><strong>${esc(book.title)}</strong>${book.author ? `<span>${esc(book.author)}</span>` : ''}
                    <button type="button" class="thinking-reaction-chip${needsReaction(book) ? ' is-pending' : ''}" data-action="rate" data-index="${index}" aria-label="${label} — ${esc(book.title)}">${label}</button>
                    ${needsAnalysis ? inProgress.has(bookKey(book)) ?
                        inProgress.get(bookKey(book)) === 'queued' ? '<span>В очереди на разметку. Карта обновится автоматически.</span>' : '<span>Проверяем описание…</span>' :
                        `<span>${!book.theme && !hasAxes ? 'Темы и оси пока не рассчитаны' : book.theme ? 'Оценки по осям пока нет' : 'Темы пока не определены'}</span>
                        <button type="button" class="thinking-reaction-chip" data-action="retry-analysis" data-index="${index}">Повторить анализ</button>` : ''}
                </div>
                ${eyeButton(visibility.isHidden(book), index)}
                <button type="button" class="thinking-icon-btn" data-action="edit" data-index="${index}" aria-label="Изменить «${esc(book.title)}»">${icon('pencil-simple')}</button>
                ${savedKeys.has(bookKey(book)) ? `<button type="button" class="thinking-icon-btn" data-action="remove" data-index="${index}" aria-label="Убрать «${esc(book.title)}»">${icon('x')}</button>` : ''}
            </li>`;
        }).join('')}</ol>` : '<p class="thinking-muted">Отметьте книгу как прочитанную или добавьте её по названию.</p>'}
        <div class="thinking-build-action">
            <button type="button" class="thinking-primary" data-action="finish"${disabled(done < MIN_BOOKS)}>${icon('asterisk')} Построить карту</button>
            ${done < MIN_BOOKS ? (scoredBooks(books, axesFor).length ? '<p class="thinking-muted">Все книги скрыты. Нажмите на перечёркнутый глаз, чтобы вернуть книгу на карту.</p>' : '<p class="thinking-muted">Для карты нужна хотя бы одна проанализированная книга с реакцией.</p>') : ''}
        </div>`;
}

function clubAction() {
    const club = selectedClub();
    if (club) return `<button type="button" class="thinking-quiet" data-action="club-books" data-club-id="${esc(club.id)}">${icon('books')} Книги моего клуба</button>`;
    return getSelectedClub() ? '' : '<button type="button" class="thinking-quiet" data-action="pick-club">Выбрать клуб</button>';
}

function editPage(draft, editing, books, inProgress, axesFor) {
    return `<div class="thinking-flow">
        ${topHeading('Книги, которые вас сформировали', 'Отметьте реакции на прочитанное и книги в планах. Темы карты определяются по прочитанным книгам.',
            `<span data-club-action>${clubAction()}</span>`)}
        ${readerLinks}
        <div class="thinking-build-grid">
            <section class="thinking-panel thinking-entry" aria-label="Добавление книги">${editForm(editing)}</section>
            <section class="thinking-panel thinking-book-list" data-thinking-queue data-info-scope>${queueContent(books, draft, inProgress, axesFor)}</section>
        </div>
    </div>`;
}

function mapCover(key) {
    const covers = getDB().books.filter(item => item.coverUrl && !item.coverUrl.startsWith('data:image/svg') && bookKey(item) === key);
    return (covers.find(item => item.coverUrl.startsWith('/')) ?? covers[0])?.coverUrl;
}

function bindBookmark(button, book) {
    const key = bookKey(book);
    const shelf = getProfile().books;
    const saved = shelf[getBookKey(book)] ?? Object.values(shelf).find(item => bookKey(item) === key);
    const status = saved?.status;
    const label = status === 'read' ? 'Прочитано' : status === 'want' ? 'В планах' : 'Отметить книгу';
    button.title = label;
    button.setAttribute('aria-label', label + ' · ' + book.title);
    button.dataset.status = status || '';
    button.innerHTML = `<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"
        fill="${status ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        ${status === 'read'
            ? '<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12 3 3 6-6" stroke="#111524" stroke-linecap="round" fill="none"/>'
            : '<path d="M5 3h14v18l-7-4.5L5 21Z"/>'}
    </svg>`;
    // The visitor's shelf never inherits another reader's reaction or note.
    button.onclick = () => openBookStatusPicker({
        title: saved?.title ?? book.title, author: saved?.author ?? book.author,
        coverUrl: saved?.coverUrl || mapCover(key),
    });
}

function constellationBookDetail(entry, group, axesFor) {
    const { book, key, contribution, themeShare } = entry;
    if (book.story) {
        return `<div class="thinking-story-heading">
            <div><strong>${esc(book.title)}</strong><span>${esc(book.author)}</span></div>
            <button type="button" class="sky-bookmark" data-star-mark></button>
            <button type="button" class="thinking-icon-btn" data-clear-constellation aria-label="Снять выделение">${icon('x')}</button>
        </div>
        ${book.contextLabel ? `<small class="thinking-muted">${esc(book.contextLabel)}</small>` : ''}
        <p class="thinking-star-story">${esc(book.story)}</p>`;
    }
    const reaction = REACTIONS[book.reaction];
    const tags = Object.keys(book.tags).length ? bookThemeScores(book.tags) : { [book.theme]: 1 };
    const cover = mapCover(key);
    return `<div class="thinking-star-heading">
        <div class="thinking-star-cover">${icon('book-open')}${cover ? `<img src="${esc(cover)}" alt="">` : ''}</div>
        <div><strong>${esc(book.title)}</strong><span>${esc(book.author)}</span><span>${book.planned ? 'Хочу прочитать и обсудить' : reaction.label} · <b style="color:${group.color}">${group.name}</b></span></div>
        <button type="button" class="sky-bookmark" data-star-mark></button>
        ${infoButton('star-info', 'Как эта книга влияет на созвездие')}
        <button type="button" class="thinking-icon-btn" data-clear-constellation aria-label="Снять выделение">${icon('x')}</button>
    </div>
    <div id="star-info" class="thinking-explanation" hidden>
    <p>На тему «${group.name}» приходится ${formatThemeShare(entry.bookShare)} веса книги. ${book.planned ? 'В прогнозе с условным весом' : 'С учётом реакции'} «${reaction.label}» (×${reaction.weight}) вклад книги в созвездие составляет <strong>${formatThemeShare(themeShare)}</strong>.</p>
    <p>Вклад в баллах — <strong>${formatContribution(contribution)}</strong>. Ниже показаны доли тем в книге и баллы за каждую тему.</p>
    <ul class="thinking-book-theme-shares" aria-label="Доли тем и баллы книги">
        ${rankedThemes(tags).map(([name, share]) => `<li style="--star-color:${THEMES[name].color}"><span class="thinking-dot"></span>${name} <strong>${formatThemeShare(share)}</strong><small>${formatContribution(share * reaction.weight)}</small></li>`).join('')}
    </ul>
    <div class="thinking-star-more">
        ${bookReadingAxes(axesFor(book))}
        ${book.note ? `<p>${esc(book.note)}</p>` : ''}
    </div>
    </div>`;
}

function publicControls(draft) {
    return `<details class="thinking-panel thinking-settings" id="thinking-public">
        <summary>Публичная книжная полка</summary>
        <div class="thinking-settings-body">
            <label class="thinking-check"><input type="checkbox" data-setting="publicAllowed"${checked(draft.publicAllowed)}> Разрешаю создать публичную ссылку</label>
            <p class="thinking-muted">По ссылке будут видны выбранные книги и реакции на них. Каждый, кому её переслали, сохранит доступ к этой копии полки.</p>
            <fieldset class="thinking-public-options"${disabled(!draft.publicAllowed)}>
                <legend>Что показать по ссылке</legend>
                <label class="thinking-check"><input type="checkbox" data-setting="showPerson"${checked(draft.showPerson)}> Имя, должность и компания</label>
                <button type="button" class="thinking-quiet" data-action="select-books">Отметить все книги</button>
                ${draft.books.map(({ title, reaction, theme, note, showBook, showNote }, index) => reactionWeight({ reaction }) && theme ? `<div class="thinking-public-book">
                    <label class="thinking-check"><input type="checkbox" data-setting="showBook" data-index="${index}"${checked(showBook)}> ${esc(title)}</label>
                    ${note ? `<label class="thinking-check thinking-note-opt"><input type="checkbox" data-setting="showNote" data-index="${index}"${checked(showNote)}${disabled(!showBook)}> Показать комментарий</label>` : ''}
                </div>` : '').join('')}
                <div class="thinking-actions">
                    <button type="button" class="thinking-secondary" data-action="share"${disabled(!makePublicShelf(draft))}>${icon('link')} Создать ссылку</button>
                </div>
                <div id="thinking-share-output" class="thinking-share-output" hidden>
                    <label for="thinking-share-link">Ссылка на вашу полку</label>
                    <input id="thinking-share-link" type="url" readonly>
                    <div class="thinking-actions"><button class="thinking-secondary" type="button" data-action="copy">${icon('copy')} Скопировать</button>
                        <button class="thinking-quiet" type="button" data-action="native-share">Поделиться</button></div>
                </div>
            </fieldset>
        </div>
    </details>`;
}

const percent = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
function comparison(value, before) {
    const current = percent.format(value) + '%';
    if (before == null || percent.format(before) === percent.format(value)) return current;
    return `<span class="thinking-before">${percent.format(before)}% → </span><span class="thinking-after">${current}</span>`;
}

function forecastPanels(snapshot, context) {
    const { motivations, taste, projected, forecast } = snapshot;
    const motives = motivations.map(([name, score]) => ({ name, value: 100 * score / motivations[0][1] }));
    const clubs = rankClubProfiles(getDB().clubs, taste, context.profiles, Infinity)
        .map(match => ({ ...match, name: match.club.name, value: match.fit }));
    if (!forecast) {
        context.baseMotives = new Map(motives.map(m => [m.name, m.value]));
        context.baseClubs = new Map(clubs.map(c => [c.club.id, c.value]));
    }
    return {
        ...snapshot,
        motives: motives.slice(0, 4).map(m => ({ ...m, before: context.baseMotives.get(m.name) ?? 0 })),
        clubs: clubs.slice(0, 3).map(c => ({ ...c, before: context.baseClubs.get(c.club.id) })),
        recommendations: nextReads(projected, context.pool),
    };
}

function liveChanges({ forecast, motives, clubs, stepBook }) {
    if (!forecast) return '';
    function highlight(label, rows) {
        const change = row => Math.abs(row.value - (row.before ?? row.value));
        const [row] = [...rows].sort((a, b) => change(b) - change(a));
        if (!row) return '';
        return `<div><span>${label} · ${esc(row.name)}</span><strong>${comparison(row.value, row.before)}</strong></div>`;
    }
    return `<section class="thinking-step-book">
        <h4>«${esc(stepBook.title)}»</h4>
        ${stepBook.author ? `<span>${esc(stepBook.author)}</span>` : ''}
    </section>${highlight('Мотив', motives)}${highlight('Клуб', clubs)}`;
}

function recommendationPanel(recommendations) {
    if (!recommendations.length) return '';
    return `<section class="thinking-panel thinking-recommendations"><h3>Что почитать дальше</h3>
        <ol>${recommendations.map(book => `<li><span class="thinking-dot" style="--star-color:${THEMES[book.theme].color}"></span>
            <div><strong>${esc(book.title)}</strong><span>${esc(book.author)} · ${THEMES[book.theme].name}</span>
            ${book.follows ? `<span class="thinking-after">После «${esc(book.follows)}»</span>` : ''}</div></li>`).join('')}</ol>
    </section>`;
}

function clubMatches(matches) {
    if (!matches.length) return '<section class="thinking-panel"><h3>Подбор клубов</h3><p>Совместимость появится после расчёта литературного вкуса.</p></section>';
    return `<section class="thinking-panel thinking-club-matches" data-info-scope>
        <div class="thinking-info-row"><h3>Клубы, которые вам подходят</h3>${infoButton('club-fit-info', 'Как подобраны клубы')}</div>
        <p id="club-fit-info" class="thinking-explanation" hidden>Чем ближе ваши читательские предпочтения к книгам клуба, тем выше процент совпадения. Актуальный профиль учитывает недавние обсуждения, исторический — все встречи.</p>
        <ul>${matches.map(({ club, fit, before, profile, currentFit, historicalFit }) => {
            const ranked = currentFit === null ? profile.historical : profile.current;
            const period = currentFit === null ? 'Исторический' : 'Актуальный';
            return `<li>
            <button type="button" data-action="open-club" data-club-id="${esc(club.id)}">
                <span><strong>${esc(club.name)}</strong><small hidden data-map-value>${period} профиль · ${ranked.count} из ${ranked.total} книг</small>
                    ${currentFit === null ? '' : `<small hidden data-map-value>Исторический профиль · ${Math.round(historicalFit)}%</small>`}</span>
                <span class="thinking-club-percent">${comparison(fit, before)} ${icon('arrow-up-right')}</span>
            </button>
        </li>`;
        }).join('')}</ul>
    </section>`;
}

function readerPanels({ projected, description, motives, forecast }) {
    return `${projected.length ? `<section class="thinking-panel"><h3>Читательский профиль</h3>
        ${forecast ? '<span class="thinking-prediction">Прогноз по книгам из планов</span>' : ''}
        <p>${esc(description)}</p>
        <button type="button" class="thinking-primary" data-action="poster">${icon('download-simple')} ${forecast ? 'Скачать исходную карту PNG' : 'Скачать постер PNG'}</button>
    </section>` : ''}
    ${motives.length ? `<section class="thinking-panel thinking-motivations" data-info-scope>
        <div class="thinking-info-row"><h3>Зачем вы читаете</h3>${infoButton('motivation-info', 'Как сравниваются мотивы чтения')}</div>
        <p class="thinking-explanation" id="motivation-info" hidden>Главный мотив принят за 100%. Остальные проценты показывают, насколько сильно выражен каждый мотив по сравнению с главным.</p>
        <ol>${motives.map(({ name, value, before }) => `<li><span>${name}</span><strong>${comparison(value, before)}</strong></li>`).join('')}</ol>
    </section>` : ''}`;
}

function results(library, books, plans, context) {
    const snapshot = forecastPanels(readingSnapshot(books, [], library.axesFor), context);
    const { projected: ready, taste } = snapshot;
    const pending = books.filter(needsReaction).length;
    return `<div class="thinking-flow thinking-result">
        ${topHeading('Моя интеллектуальная карта', '',
            `<button type="button" class="thinking-quiet" data-action="edit-map">${pending ? 'Дополнить реакции' : 'Изменить книги'}</button>`)}
        <div class="thinking-result-grid">
            <div id="reading-order-slot"></div>
            <div class="thinking-result-aside">
                ${ready.length || plans.length ? starChart(ready, scoredBooks(books, library.axesFor).length, plans) : '<p class="thinking-muted">На карте нет видимых книг. Откройте «Изменить книги», чтобы вернуть их.</p>'}
                ${calculationWindow(ready, taste)}
                ${[biographies, professionals, [msuMap]].map((readers, index) => `<section class="reader-maps">
                    <h3>${['Что читают другие','Профессионалы','Книжные клубы'][index]}</h3>
                    <div class="reader-maps-strip">
                        ${readers.map(reader => `<a href="${reader.hash}" class="reader-map-card">
                            <canvas data-reader-thumbnail aria-hidden="true"></canvas>
                            <span>Карта «${esc(reader.shelf.person.name)}»</span>
                            <strong class="reader-map-match" data-reader-match aria-live="polite" aria-atomic="true"></strong>
                        </a>`).join('')}
                    </div>
                </section>`).join('')}
            </div>
            <aside class="thinking-result-aside">
                <div data-forecast-reader>${readerPanels(snapshot)}</div>
                <div data-forecast-clubs>${clubMatches(snapshot.clubs)}</div>
                <div data-forecast-reads>${recommendationPanel(snapshot.recommendations)}</div>
            </aside>
        </div>
    </div>`;
}

const biographies = [
    {
        hash: '#shelf=lebedev', shelf: lebedev, shortName: 'Артемий', linkName: 'Артемия Лебедева',
    },
    {
        hash: '#shelf=yarovitsyna', shelf: yarovitsyna, shortName: 'Зоя', linkName: 'Зои Яровицыной',
    },
    {
        hash: '#shelf=vodianova', shelf: vodianova, shortName: 'Наталья', linkName: 'Натальи Водяновой',
    },
    {
        hash: '#shelf=keanu', shelf: keanu, shortName: 'Киану', linkName: 'Киану Ривза',
    },
    {
        hash: '#shelf=glukhovsky', shelf: glukhovsky, shortName: 'Дмитрий', linkName: 'Дмитрия Глуховского',
    },
    {
        hash: '#shelf=cooper', shelf: cooper, shortName: 'Брэдли', linkName: 'Брэдли Купера',
    },
    {
        hash: '#shelf=jackman', shelf: jackman, shortName: 'Хью', linkName: 'Хью Джекмана',
    },
];
const featuredReaders = [...biographies, ...professionals, msuMap];
const featuredReader = shelf => featuredReaders.find(reader => reader.shelf === shelf);
const linksFor = readers => readers.map(reader =>
    `<a class="thinking-quiet reader-link" href="${reader.hash}">${icon('compass')} Карта ${reader.linkName} · сравнить со своей</a>`
).join('');

const readerLinks = linksFor(biographies) + '<h3 class="professional-heading">Профессионалы</h3>' + linksFor(professionals) + '<h3 class="professional-heading">Книжные клубы</h3>' + linksFor([msuMap]);

function rankReaderMaps(cards, books) {
    const label = books.some(book => book.planned) ? 'Прогноз' : 'Совпадение';
    // Start from the catalogue order on every step so ties are reversible.
    const ranked = cards.map(({ card, shelf, match }) => {
        const overlap = compareMaps(books, shelf.books)?.overlap;
        const text = overlap == null ? '' : label + ' ' + formatThemeShare(overlap);
        if (match.textContent !== text) match.textContent = text;
        return { card, score: overlap ?? -1 };
    }).sort((a, b) => b.score - a.score);
    const positions = new Map();
    for (const { card } of ranked) {
        const index = positions.get(card.parentElement) ?? 0;
        positions.set(card.parentElement, index + 1);
        const strip = card.parentElement;
        if (strip.children[index] !== card) strip.insertBefore(card, strip.children[index]);
    }
}

function comparisonPanel(books, reader) {
    const result = compareMaps(books, reader.shelf.books);
    if (!result) return '<p class="thinking-muted">Чтобы сравнить темы, добавьте хотя бы одну прочитанную книгу с известными темами в свою карту.</p>';
    const { themes, overlap, common } = result;
    const max = Math.max(...themes.flatMap(row => [row.mine, row.theirs]));
    return `<details class="thinking-panel thinking-settings reader-compare">
        <summary>Сравнить со своей картой · сходство ${formatThemeShare(overlap)}</summary>
        <div class="thinking-settings-body">
            <p>На обеих картах книги распределяются по одним и тем же ${Object.keys(THEMES).length} темам. Вес книги зависит от оценки, поэтому даже при одинаковых списках доли тем могут отличаться.</p>
            <p>Для каждой темы берём меньшую из двух долей и складываем их. Учитываем все темы прочитанного, включая те, что меньше 5%. Планы в расчёт не входят.</p>
            <p>${common.length ? 'Общие книги — ' + common.map(book => '«'+esc(book.title)+'»').join(', ') : 'Общих книг пока нет.'}</p>
            <table><thead><tr><th>Тема</th><th>Вы</th><th>${reader.shortName}</th></tr></thead>
            <tbody>${themes.map(({name,mine,theirs})=>`<tr><th scope="row">${esc(name)}</th>${[mine,theirs].map(share=>`<td style="--share:${100 * share / max}%">${formatThemeShare(share)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        </div></details>`;
}

function yearFilter({ years, books, allYearsLabel }, selected) {
    if (!years) return '';
    const options = ['', ...Object.keys(years).reverse()];
    return `<div class="reading-years" role="group" aria-label="Год чтения">
        ${options.map(year => `<button type="button" data-reading-year="${year}" aria-pressed="${year === selected}">
            ${year || 'Все'} <small>${year ? books.filter(book => book.year === year).length : books.length}</small>
        </button>`).join('')}
    </div><p class="thinking-muted">${esc(years[selected] ?? allYearsLabel ?? 'Список за 2024 год неполный. В 2023 году часть книг осталась недочитанной.')}</p>`;
}

function visitorPage(original, axesFor, ownBooks, year, shelf) {
    const featured = featuredReader(original);
    const { name, role, company } = shelf.person;
    return `<div class="thinking-flow thinking-result">
        <p class="thinking-brand">Авиарежим · ${featured === msuMap ? 'Книжные клубы' : professionals.includes(featured) ? 'Профессионалы' : 'Интеллектуальные биографии'}</p>
        ${topHeading(name ? `Интеллектуальная карта · ${esc(name)}` : 'Интеллектуальная карта',
            featured === msuMap ? esc(shelf.introduction) : shelf.years ? 'Списки чтения за 2023–2025 годы. Нажмите на звезду, чтобы узнать о книге или курсе.' : featured ? esc(shelf.introduction ?? 'Нажмите на звезду, чтобы прочитать историю книги.') : [role, company].filter(Boolean).map(esc).join(' · '),
            featured && ratedBooks(ownBooks).length ? '<button type="button" class="thinking-secondary" data-action="my-map">Моя карта</button>' : '<button type="button" class="thinking-primary" data-action="own">Собрать свою карту</button>')}
        ${yearFilter(original, year)}
        ${featured ? comparisonPanel(ownBooks, { ...featured, shelf }) : ''}
        ${ratedBooks(shelf.books).length ? starChart(shelf.books) : ''}
        ${calculationWindow(shelf.books, summarizeReadingAxes(shelf.books, axesFor, reactionWeight), shelf.scoring)}
        ${featured ? '' : `<section class="thinking-panel thinking-book-list"><h3>Книжная полка</h3>
            <ol>${shelf.books.map(book => `<li>
                <span class="thinking-dot" style="--star-color:${THEMES[book.theme].color}"></span>
                <div><strong>${esc(book.title)}</strong><span>${bookMeta(book)}</span>
                ${book.note ? `<p>${esc(book.note)}</p>` : ''}</div>
            </li>`).join('')}</ol>
        </section>`}
    </div>`;
}

export function initIntellectualMap(openClub) {
    const root = document.getElementById('thinking-content');
    if (!root) return;
    initMapInfo(root);
    const library = openBookLibrary(localStorage);
    let owner = getAccountId();
    const visibleBooks = () => mapVisibility(localStorage, owner).visible(books);
    let epoch = 0;
    let pending, savedBooks, broken, busy, retry, timer, synced, failed;
    function readLocal() {
        broken = false;
        let value;
        try {
            value = loadMap(localStorage, owner);
        } catch {
            broken = true;
            value = { draft: cleanDraft(), pending: {} };
        }
        pending = value.pending;
        const result = enrichDraft(value.draft, library);
        savedBooks = result.books.slice();
        return result;
    }
    let draft = readLocal();
    let books = readQueue(draft, library);
    let suggestions = [];
    let mode = draft.finishedAt ? (scoredBooks(books, library.axesFor).length >= MIN_BOOKS ? 'result' : 'edit') : 'landing';
    let editing = null;
    const annotationRequests = new Map();
    let poll;
    const attempted = new Set();
    let rating;
    const dialog = document.createElement('dialog');
    dialog.className = 'thinking-rating-dialog';
    dialog.setAttribute('data-info-scope', '');
    initMapInfo(dialog);
    dialog.setAttribute('aria-labelledby', 'thinking-rating-title');
    document.body.appendChild(dialog);
    let readingYear = '';
    let publicShelf, disposeTour, refreshBookmarks, selectedStar;
    let routeVersion = 0;
    let shareVersion = 0;
    let shareUrl = '';
    const status = document.createElement('p');
    status.className = 'thinking-toast';
    status.setAttribute('role', 'status');
    status.hidden = true;
    root.after(status);
    let statusTimer;

    function notify(message) {
        status.textContent = message;
        status.hidden = false;
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => { status.hidden = true; }, 4200);
    }

    function persist() {
        try {
            if (broken || owner !== getAccountId()) throw new Error('Storage unavailable');
            localStorage.setItem(mapStorageKey(owner), JSON.stringify({ ...draft, pending }));
            savedBooks = draft.books.slice();
        } catch {
            notify('На этом устройстве черновик не сохранился.');
        }
    }

    function save() {
        if (owner) pending = queueChanges(pending, savedBooks, draft.books);
        persist();
        if (owner && Object.keys(pending).length) requestSync(250);
        updateBackup();
    }

    function requestSync(delay = 0) {
        if (!owner) return;
        clearTimeout(timer);
        timer = setTimeout(sync, delay);
    }

    async function sync() {
        if (!owner || owner !== getAccountId()) return;
        if (busy) { retry = true; return; }
        const version = epoch;
        const sent = pending;
        busy = true;
        failed = false;
        updateBackup();
        try {
            const remote = await syncMapBooks(owner, sent);
            if (version !== epoch) return;
            const merged = mergeMap(draft.books, pending, sent, remote);
            // Remote records may predate the catalogue's topic annotations.
            merged.books = enrichDraft({ ...draft, books: merged.books }, library).books;
            const changed = JSON.stringify(draft.books) !== JSON.stringify(merged.books);
            const firstLoad = !draft.books.length && merged.books.length;
            const wasPending = Object.keys(pending).length;
            pending = merged.pending;
            synced = true;
            failed = Object.keys(pending).some(key => pending[key] === sent[key]);
            if (!changed && !wasPending) return;
            draft.books = merged.books;
            if (firstLoad && scoredBooks(readQueue(draft, library), library.axesFor).length) {
                draft.finishedAt ||= new Date().toISOString();
                draft.clubStepDone = true;
                if (location.hash !== '#thinking-start') mode = 'result';
            }
            persist();
            if (changed) {
                if (!readQueue(draft, library).length && mode === 'result') mode = 'edit';
                const form = root.querySelector('#thinking-book-form');
                const typing = form && (editing || form.elements.title.value || form.elements.note.value || form.elements.author.value);
                if (typing) { mode = 'edit'; refreshQueue(); }
                else if (!publicShelf || featuredReader(publicShelf)) render();
                window.dispatchEvent(new Event('mapReactionUpdated'));
            }
        } catch {
            if (version === epoch) failed = true;
        } finally {
            if (version === epoch) {
                busy = false;
                updateBackup();
                if (retry) { retry = false; requestSync(); }
            }
        }
    }

    const backups = document.createElement('div');
    backups.className = 'thinking-backups';
    root.after(backups);
    function guestBooks() {
        if (!owner || !synced) return [];
        try { return missingBooks(draft.books, loadMap(localStorage, null).draft); }
        catch { return []; }
    }
    function updateBackup() {
        backups.hidden = Boolean(publicShelf);
        if (publicShelf) return;
        const count = guestBooks().length;
        const label = broken ? 'Локальная копия повреждена. Скачайте резервную копию.' :
            !owner ? 'Карта хранится на этом устройстве' : failed ? 'Не удалось синхронизировать карту' :
            busy || !synced || Object.keys(pending).length ? 'Синхронизация карты…' : 'Книги и реакции сохранены в аккаунте';
        backups.innerHTML = `<div class="thinking-muted" role="status">${label}</div>
            ${failed ? '<button type="button" class="thinking-secondary" data-backup="retry">Повторить</button>' : ''}
            ${count ? '<button type="button" class="thinking-secondary" data-backup="guest">Добавить из карты на устройстве · ' + count + '</button>' : ''}
            ${draft.books.length ? '<button type="button" class="thinking-quiet" data-backup="export">Скачать копию карты</button>' : ''}
            <button type="button" class="thinking-quiet" data-backup="import">Восстановить из файла</button>`;
    }
    function addBackup(source) {
        const additions = missingBooks(draft.books, source);
        if (!additions.length) return notify('В копии нет новых книг.');
        if (!confirm('Добавить в карту ' + bookCount(additions.length) + ' с реакциями? На полку попадут только недостающие книги. Существующие оценки сохранятся.')) return;
        draft.books.push(...additions);
        draft.clubStepDone = true;
        draft.changedAt = new Date().toISOString();
        if (scoredBooks(readQueue(draft, library), library.axesFor).length) draft.finishedAt ||= draft.changedAt;
        mode = draft.finishedAt ? 'result' : 'edit';
        save();
        for (const book of additions) if (!getProfile().books[getBookKey(book)]) syncReactionStatus(book);
        render({ top: true });
        window.dispatchEvent(new Event('mapReactionUpdated'));
    }
    backups.addEventListener('click', event => {
        switch (event.target.dataset.backup) {
        case 'retry': requestSync(); break;
        case 'guest': addBackup({ books: guestBooks() }); break;
        case 'export':
            downloadBlob(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }), 'моя-карта-книг.json');
            break;
        case 'import': {
            const version = epoch;
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = async () => {
                const file = input.files[0];
                if (!file) return;
                try {
                    if (file.size > 5000000) throw new Error();
                    const source = JSON.parse(await file.text());
                    if (!Array.isArray(source?.books)) throw new Error();
                    if (epoch === version) addBackup(source);
                } catch { notify('Не удалось прочитать копию карты. Выберите файл JSON.'); }
            };
            input.click();
            break;
        }
        }
    });

    let forecastKeys = '';
    let forecastStep = 0;
    let refreshOrder, refreshAnnotation;
    function profilePlans(entries, order) {
        const profile = getProfile();
        const plans = plannedBooks(entries, profile.books, library, order ?? profile.user.readingOrder);
        return mapVisibility(localStorage, owner).visible(plans);
    }
    function render({ focusTitle = false, top = false, restoreStar } = {}) {
        refreshBookmarks = selectedStar = null;
        disposeTour?.();
        disposeTour = null;
        updateBackup();
        shareUrl = '';
        shareVersion++;
        books = readQueue(draft, library);
        const visible = visibleBooks();
        const plans = !publicShelf && mode === 'result' ? profilePlans(books) : [];
        refreshOrder = refreshAnnotation = null;
        forecastStep = Math.min(forecastStep, plans.length);
        forecastKeys = JSON.stringify(plans.map(bookKey));
        const context = !publicShelf && mode === 'result' ? {
            profiles: clubReadingProfiles(getDB().books, library.axesFor),
            pool: recommendationPool(library.list(), books.concat(Object.values(getProfile().books))),
        } : null;
        const shownShelf = publicShelf && { ...publicShelf, books: publicShelf.books
            .filter(book => !publicShelf.years || !readingYear || book.year === readingYear)
            .map(book => {
                if (Object.keys(book.tags ?? {}).length) return book;
                const tags = library.lookup(book)?.tags;
                return tags ? { ...book, tags, theme: rankedThemes(bookThemeScores(tags))[0]?.[0] || book.theme } : book;
            }) };
        root.innerHTML = publicShelf ? visitorPage(publicShelf, library.axesFor, ratedBooks(visible), readingYear, shownShelf) : mode === 'result' ? results(library, visible, plans, context) :
            mode === 'edit' ? editPage(draft, editing, books, annotationRequests, library.axesFor) : mode === 'club' ? clubStep() : landing(books, draft.clubStepDone);
        if (root.querySelector('[data-preview]')) drawConstellation(root.querySelector('[data-preview]'), exampleBooks, { maxGroups: PREVIEW_THEMES });
        root.querySelectorAll('[data-reading-year]').forEach(button => button.addEventListener('click', () => {
            if (readingYear === button.dataset.readingYear) return;
            readingYear = button.dataset.readingYear;
            selectedStar = null;
            render();
            root.querySelector('[data-reading-year][aria-pressed="true"]')?.focus({ preventScroll: true });
        }));
        const cards = [...root.querySelectorAll('.reader-map-card')].map(card => {
            const { shelf } = featuredReaders.find(reader => reader.hash === card.hash);
            drawMapThumbnail(card.querySelector('[data-reader-thumbnail]'), shelf.books);
            return { card, shelf, match: card.querySelector('[data-reader-match]') };
        });
        rankReaderMaps(cards, visible);
        const calculation = root.querySelector('.thinking-calculation');
        if (calculation) {
            root.querySelector('[data-open-calculation]').addEventListener('click', () => {
                calculation.showModal();
                calculation.querySelector('.thinking-calculation-body').scrollTop = 0;
            });
            calculation.querySelector('[data-close-calculation]').addEventListener('click', () => calculation.close());
            calculation.addEventListener('click', event => {
                if (event.target === calculation) calculation.close();
            });
        }
        const chart = root.querySelector('[data-chart]');
        if (chart) {
            const figure = chart.closest('.thinking-chart');
            const detail = figure.querySelector('#thinking-star-detail');
            const basics = figure.querySelector('[data-map-basics]');
            const originalBasics = basics.textContent;
            let selectedBook;
            const options = {
                onSelect(entry, group) {
                    detail.hidden = !entry;
                    detail.innerHTML = entry ? constellationBookDetail(entry, group, library.axesFor) : '';
                    selectedBook = entry?.book;
                    selectedStar = entry && { key: entry.key, theme: group.name };
                    if (selectedBook) bindBookmark(detail.querySelector('[data-star-mark]'), selectedBook);
                    detail.scrollTop = 0;
                    detail.classList.toggle('is-selected', Boolean(entry));
                    calculation.querySelectorAll('[data-constellation-book]').forEach(button =>
                        button.setAttribute('aria-pressed', String(button.dataset.constellationBook === entry?.key)));
                    detail.querySelector('img')?.addEventListener('error', event => event.target.remove(), { once: true });
                },
                onTheme(theme) {
                    const section = [...calculation.querySelectorAll('[data-constellation-group]')].find(item => item.dataset.constellationGroup === theme);
                    if (!section) return;
                    calculation.showModal();
                    section.open = true;
                    section.querySelector('summary')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    section.querySelector('summary')?.focus({ preventScroll: true });
                },
            };
            const current = shownShelf?.books ?? ratedBooks(visible);
            const polar = figure.querySelector('[data-polar]');
            let controls;
            refreshBookmarks = () => {
                if (controls.polar) bindBookmark(polar.querySelector('[data-polar-mark]'), controls.polar.book);
                if (selectedBook) bindBookmark(detail.querySelector('[data-star-mark]'), selectedBook);
            };
            function updateSky(entries, stepBook) {
                disposeTour?.();
                controls = drawConstellation(chart, entries, { ...options, stepBook });
                disposeTour = mapTour(figure, controls);
                const leader = controls.polar;
                refreshBookmarks();
                polar.hidden = !leader;
                const title = leader ? `«${leader.book.title}»` : '';
                const text = polar.querySelector('strong');
                if (text.textContent !== title) text.textContent = title;
            }
            updateSky(current);
            if (restoreStar) controls.select(restoreStar.key, restoreStar.theme);
            polar.querySelector('[data-polar-book]').addEventListener('click', () => {
                const leader = controls.polar;
                if (leader) controls.select(leader.key, leader.theme);
            });
            const slider = figure.querySelector('input[type="range"]');
            if (slider && plans.length) {
                const output = figure.querySelector('output');
                const hint = output.textContent;
                const ends = figure.querySelectorAll('[data-step]');
                const orderButton = figure.querySelector('[data-reading-order]');
                let editor;
                function stepHint() {
                    return editor ? 'Сдвиньте ползунок, чтобы увидеть влияние очереди на карту.' : hint;
                }
                orderButton?.addEventListener('click', () => {
                    if (editor) {
                        root.querySelector('#reading-order-slot [data-cancel]')?.focus();
                        return;
                    }
                    const forecastBooks = new Set(plans.map(bookKey));
                    editor = openReadingOrder({
                        host: root.querySelector('#reading-order-slot'),
                        inForecast: book => forecastBooks.has(bookKey(book)),
                        step: Number(slider.value),
                        onPreview: order => refreshOrder(profilePlans(books, order)),
                        onClose(saved) {
                            editor = null;
                            orderButton.setAttribute('aria-expanded', 'false');
                            if (!Number(slider.value)) output.textContent = hint;
                            if (!saved) refreshOrder(profilePlans(books));
                            orderButton.focus({ preventScroll: true });
                        },
                    });
                    orderButton.setAttribute('aria-expanded', String(Boolean(editor)));
                    if (!Number(slider.value)) output.textContent = stepHint();
                });
                function preview() {
                    const count = Number(slider.value);
                    forecastStep = count;
                    editor?.highlight(count);
                    const added = plans.slice(0, count);
                    const snapshot = forecastPanels(readingSnapshot(visible, added, library.axesFor), context);
                    const { projected, taste } = snapshot;
                    const message = count ? `В планах · Шаг ${count} из ${plans.length}` : stepHint();
                    output.textContent = message;
                    slider.setAttribute('aria-valuetext', count ? `${message}. ${snapshot.stepBook.title}` : 'Текущая карта');
                    slider.style.setProperty('--progress', (100 * count / plans.length) + '%');
                    ends.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.step) === count)));
                    options.onSelect(null);
                    basics.textContent = count ? 'Голубое кольцо отмечает книги из планов, двойное — книгу текущего шага. Стрелки сравнивают прогноз с текущей картой.' : originalBasics;
                    updateSky(projected, snapshot.stepBook);
                    rankReaderMaps(cards, projected);
                    calculation.querySelector('.thinking-calculation-body').innerHTML = calculationBody(projected, taste);
                    const open = ['motivation-info', 'club-fit-info'].filter(id => root.querySelector('#' + id)?.hidden === false);
                    root.querySelector('[data-forecast-reader]').innerHTML = readerPanels(snapshot);
                    root.querySelector('[data-forecast-clubs]').innerHTML = clubMatches(snapshot.clubs);
                    root.querySelector('[data-forecast-reads]').innerHTML = recommendationPanel(snapshot.recommendations);
                    figure.querySelector('[data-live-changes]').innerHTML = liveChanges(snapshot);
                    open.forEach(id => setMapInfo(root, id, true));
                }
                function refreshPlan(book) {
                    const plan = plans.find(item => bookKey(item) === bookKey(book));
                    if (!plan) return;
                    const tags = library.lookup(plan)?.tags;
                    if (tags && !plan.theme) {
                        plan.tags = tags;
                        plan.theme = rankedThemes(bookThemeScores(tags))[0]?.[0] ?? '';
                    }
                    if (Number(slider.value)) preview();
                }
                refreshAnnotation = refreshPlan;
                slider.addEventListener('input', preview);
                refreshOrder = next => {
                    if (!reorderForecast(plans, next)) return false;
                    // Use the same update as a slider change, without replacing the range input.
                    preview();
                    return true;
                };
                if (forecastStep) {
                    slider.value = String(forecastStep);
                    preview();
                }
                ends.forEach(button => button.addEventListener('click', () => {
                    slider.value = button.dataset.step;
                    preview();
                }));
            }
            calculation.addEventListener('click', event => {
                const select = event.target.closest('[data-constellation-book]');
                if (!select) return;
                calculation.close();
                controls.select(select.dataset.constellationBook, select.dataset.constellationTheme);
                detail.scrollIntoView({ block: 'nearest' });
            });
            figure.addEventListener('click', event => {
                if (event.target.closest('[data-clear-constellation]')) controls.clear();
            });
        }
        if (focusTitle) root.querySelector('#thinking-book-title')?.focus();
        if (top) root.closest('.m-page').scrollTop = 0;
    }

    async function route() {
        const current = ++routeVersion;
        readingYear = '';
        publicShelf = featuredReaders.find(reader => reader.hash === (location.hash === '#shelf=msu-2026' ? msuMap.hash : location.hash))?.shelf ?? null;
        if (!publicShelf && location.hash.startsWith(PUBLIC_PREFIX)) {
            render();
            const result = await decodeShelf(location.hash.slice(PUBLIC_PREFIX.length));
            if (current !== routeVersion) return;
            publicShelf = result;
            if (!result) notify('Эта ссылка на полку повреждена или неполная.');
        } else if (location.hash === '#thinking-start') {
            mode = draft.clubStepDone || getSelectedClub() ? 'edit' : 'club';
        }
        render({ top: true });
        if (publicShelf) {
            const shelf = publicShelf;
            let changed = false;
            for (const book of shelf.books) {
                if (current !== routeVersion || shelf !== publicShelf) return;
                if (library.axesFor(book) && book.theme) continue;
                const shared = await sharedAnnotation(book, AbortSignal.timeout(45000)).catch(() => null);
                if (shared?.pending) { scheduleCheck(); continue; }
                if (shared && library.save({ title: book.title, author: book.author, ...shared })) changed = true;
            }
            if (changed && current === routeVersion && shelf === publicShelf) render({ restoreStar: selectedStar });
        }
    }

    function updateSharing() {
        shareUrl = '';
        shareVersion++;
        const fieldset = root.querySelector('.thinking-public-options');
        if (!fieldset) return;
        fieldset.disabled = !draft.publicAllowed;
        root.querySelector('[data-action="share"]').disabled = !makePublicShelf(draft);
        root.querySelector('#thinking-share-output').hidden = true;
        fieldset.querySelectorAll('[data-setting="showNote"]').forEach(input => {
            input.disabled = !draft.books[Number(input.dataset.index)].showBook;
        });
    }

    function setFeedback(message) {
        const feedback = root.querySelector('#thinking-form-feedback');
        if (feedback) feedback.textContent = message;
    }

    function chooseBook(book) {
        const form = root.querySelector('#thinking-book-form');
        form.elements.title.value = book.title;
        form.elements.author.value = book.author || '';
        root.querySelector('#thinking-suggestions').hidden = true;
        setFeedback('');
    }

    function refreshQueue() {
        books = readQueue(draft, library);
        const queue = root.querySelector('[data-thinking-queue]');
        if (queue) queue.innerHTML = queueContent(books, draft, annotationRequests, library.axesFor);
        if (mode === 'result' && !publicShelf) {
            const pending = books.filter(needsReaction).length;
            root.querySelector('[data-action="edit-map"]').textContent = pending ? 'Дополнить реакции' : 'Изменить книги';
        }
    }

    function saveBook(book, previous = book) {
        const key = bookKey(previous);
        const index = draft.books.findIndex(item => bookKey(item) === key);
        if (index < 0) draft.books.push(book);
        else draft.books[index] = book;
        draft.changedAt = new Date().toISOString();
        save();
    }

    function syncReactionStatus(book) {
        const reaction = REACTIONS[book.reaction];
        const status = reaction?.readingStatus ?? (reaction?.weight ? 'read' : null);
        if (!status) return;
        const key = bookKey(book);
        const shelf = getProfile().books;
        const saved = shelf[getBookKey(book)] ?? Object.values(shelf).find(item => bookKey(item) === key);
        if (saved?.status === status) return;
        const coverUrl = book.coverUrl || saved?.coverUrl || getDB().books.find(item =>
            item.coverUrl && bookKey(item) === key)?.coverUrl;
        setBookStatus({ ...book, ...saved, coverUrl }, status);
    }

    function scheduleCheck() {
        if (poll) return;
        poll = setTimeout(() => {
            poll = null;
            if (publicShelf) {
                route();
                return;
            }
            for (const item of [...readQueue(draft, library), ...profilePlans(books)]) {
                if (annotationRequests.get(bookKey(item)) === 'queued') annotateBook(item, true);
            }
        }, 120000);
    }

    async function annotateBook(book, retry = false) {
        const version = epoch;
        const key = bookKey(book);
        const hasAxes = library.axesFor(book);
        if ((book.theme && hasAxes) || annotationRequests.get(key) === 'fetching' || (!retry && attempted.has(key))) return;
        attempted.add(key);
        annotationRequests.set(key, 'fetching');
        refreshQueue();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 45000);
        let changed = false;
        try {
            const cached = library.lookup(book);
            const knownTags = Object.keys(book.tags ?? {}).length ? book.tags : cached?.tags ?? {};
            const shared = !hasAxes || !Object.keys(knownTags).length ? await sharedAnnotation(book, controller.signal) : null;
            if (version !== epoch) return;
            if (shared?.pending) {
                annotationRequests.set(key, 'queued');
                scheduleCheck();
                return;
            }
            const tags = Object.keys(knownTags).length ? knownTags : shared?.tags ?? {};
            const axes = hasAxes ? null : shared?.axes;
            const theme = rankedThemes(bookThemeScores(tags))[0]?.[0];
            if (version !== epoch) return;
            const current = draft.books.find(item => bookKey(item) === key);
            if (!current || book.planned) {
                // Shelf-only entries must never create a reaction or change reading status.
                if (theme || axes) changed = library.save({ ...book, tags, axes });
            } else {
                if ((theme && !current.theme) || axes) library.save({ ...current, tags, axes });
                if (theme && !current.theme) saveBook({ ...current, tags, theme });
                changed = Boolean(theme && !current.theme) || Boolean(axes && library.axesFor(current));
            }
            if (changed) window.dispatchEvent(new Event('readingAxesUpdated'));
        } catch {
            // The reaction stays saved when no usable catalogue description is available.
        } finally {
            clearTimeout(timeout);
            if (version !== epoch) return;
            if (annotationRequests.get(key) !== 'queued') annotationRequests.delete(key);
            if (changed && book.planned) refreshAnnotation?.(book);
            else if (changed && reactionWeight(book) && mode === 'result' && !publicShelf) render();
            else refreshQueue();
        }
    }

    async function resumeAnalysis() {
        const version = epoch;
        const queue = readQueue(draft, library);
        const read = new Set(Object.values(getProfile().books).filter(b => b?.status === 'read').map(bookKey));
        const candidates = queue.filter(book => reactionWeight(book) || read.has(bookKey(book)));
        for (const book of candidates.concat(profilePlans(queue))) {
            if (version !== epoch) break;
            if (!book.theme || !library.axesFor(book)) await annotateBook(book);
        }
    }

    function showRating(book) {
        const key = bookKey(book);
        const current = draft.books.find(item => bookKey(item) === key);
        const effective = books.find(item => bookKey(item) === key)?.reaction;
        rating = { book };
        dialog.innerHTML = `<div class="thinking-rating-head"><h3 id="thinking-rating-title">${esc(book.title)}</h3>
            <button type="button" data-close-rating aria-label="Закрыть">${icon('x')}</button></div>
            <div class="thinking-info-row"><p>${current?.reaction === LEGACY_DISCUSSION ? 'Уточните, прочитали ли вы книгу.' : 'Как вы относитесь к этой книге?'}</p>
                ${infoButton('rating-info', 'Вес реакций')}</div>
            <p hidden id="rating-info">Чем выше вес реакции, тем заметнее книга на карте. Книги в планах пока не влияют на созвездия.</p>
            <div class="thinking-rating-options">
                ${Object.entries(REACTIONS).map(([key, { label, icon: emoji, weight }]) =>
                    `<button type="button" data-reaction="${key}" aria-pressed="${effective === key}"><span>${emoji}</span>${label}<small hidden data-map-value>${weight ? '×' + weight : 'В планах'}</small></button>`).join('')}
            </div>
            ${current?.reaction ? '<button type="button" class="thinking-rating-clear" data-reaction="">Снять реакцию</button>' : ''}`;
        dialog.showModal();
    }

    dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('[data-close-rating]')) {
            dialog.close();
            return;
        }
        const action = event.target.closest('[data-reaction]');
        if (!action || !rating) return;
        const { book } = rating;
        const existing = draft.books.find(item => bookKey(item) === bookKey(book));
        const tags = Object.keys(existing?.tags ?? {}).length ? existing.tags : library.lookup(book)?.tags ?? book.tags ?? {};
        const theme = rankedThemes(bookThemeScores(tags))[0]?.[0] ?? existing?.theme ?? '';
        const reaction = action.dataset.reaction;
        const updated = { title: book.title, author: book.author ?? '', ...existing, reaction, tags, theme };
        dialog.close();
        if (reaction || existing) saveBook(updated);
        syncReactionStatus({ ...book, ...updated });
        if (reactionWeight(updated)) annotateBook(updated);
        window.dispatchEvent(new Event('mapReactionUpdated'));
        if (mode === 'result' && !publicShelf) {
            if (!scoredBooks(readQueue(draft, library), library.axesFor).length) mode = 'edit';
            render();
        } else refreshQueue();
    });

    function continueToBooks() {
        draft.clubStepDone = true;
        save();
        editing = null;
        mode = 'edit';
        render({ top: true });
        resumeAnalysis();
    }

    root.addEventListener('input', event => {
        const input = event.target;
        if (input.dataset.person) {
            draft.person[input.dataset.person] = input.value.slice(0, 90);
            save();
            updateSharing();
        }
        if (!['thinking-book-title', 'thinking-book-author'].includes(input.id)) return;
        setFeedback('');
        if (input.id !== 'thinking-book-title') return;
        const query = normalizeTitle(input.value);
        const list = root.querySelector('#thinking-suggestions');
        suggestions = query.length < 2 ? [] : catalogBooks(library)
            .filter(book => normalizeTitle(book.title).includes(query) || normalizeTitle(book.author).includes(query))
            .sort((a, b) => Number(normalizeTitle(b.title).startsWith(query)) - Number(normalizeTitle(a.title).startsWith(query)))
            .slice(0, 6);
        list.hidden = !suggestions.length;
        list.innerHTML = suggestions.map((book, index) => `<button type="button" data-action="suggestion" data-index="${index}">
            <strong>${esc(book.title)}</strong><span>${esc(book.author)}</span>
        </button>`).join('');
    });

    root.addEventListener('change', event => {
        const input = event.target;
        if (input.id === 'thinking-club-select') {
            root.querySelector('[data-action="choose-club"]').disabled = !input.value;
            return;
        }
        const prop = input.dataset.setting;
        if (!prop) return;
        if (['showBook', 'showNote'].includes(prop)) draft.books[Number(input.dataset.index)][prop] = input.checked;
        else draft[prop] = input.checked;
        save();
        updateSharing();
        root.querySelector('[data-action="research"]').disabled = !draft.researchAllowed;
    });

    root.addEventListener('submit', event => {
        if (event.target.id !== 'thinking-book-form') return;
        event.preventDefault();
        const form = event.target;
        const formData = new FormData(form);
        const book = {
            title: formData.get('title').trim(), author: formData.get('author').trim(),
            reaction: formData.get('reaction'), note: formData.get('note').trim(),
            showBook: editing?.showBook ?? false, showNote: editing?.showNote ?? false,
        };
        if (!book.title) {
            setFeedback('Введите название книги.');
            return;
        }
        if (!book.author && (!editing || bookKey(editing) !== bookKey(book))) {
            const matches = catalogBooks(library).filter(item => normalizeTitle(item.title) === normalizeTitle(book.title));
            if (matches.length > 1) {
                setFeedback('Есть несколько книг с таким названием. Выберите книгу из подсказок или укажите автора.');
                return;
            }
            if (matches.length === 1) book.author = matches[0].author;
        }
        const key = bookKey(book);
        const existing = books.find(item => bookKey(item) === key);
        if (existing && editing && bookKey(editing) !== key) {
            setFeedback('Эта книга уже есть в списке.');
            return;
        }
        book.tags = existing?.tags && Object.keys(existing.tags).length ? existing.tags : library.lookup(book)?.tags ?? {};
        book.theme = rankedThemes(bookThemeScores(book.tags))[0]?.[0] ?? '';
        book.reaction ||= !editing ? existing?.reaction ?? '' : '';
        saveBook(book, editing ?? book);
        if (existing?.reaction !== book.reaction) syncReactionStatus(book);
        if (!book.reaction || reactionWeight(book)) annotateBook(book);
        window.dispatchEvent(new Event('mapReactionUpdated'));
        editing = null;
        render({ focusTitle: true });
    });

    window.addEventListener('mapVisibilityChanged', () => {
        if (mode === 'edit' && !publicShelf) refreshQueue();
        else if (mode === 'result' || featuredReader(publicShelf)) render();
        window.dispatchEvent(new Event('mapReactionUpdated'));
    });

    root.addEventListener('click', async event => {
        const eye = event.target.closest('[data-eye]');
        if (eye && !publicShelf && mode === 'edit') {
            const index = Number(eye.dataset.eye);
            if (!books[index]) return;
            try { mapVisibility(localStorage, owner).toggle(books[index]); }
            catch { return notify('Не удалось сохранить видимость книги'); }
            window.dispatchEvent(new Event('mapVisibilityChanged'));
            root.querySelector('[data-eye="' + index + '"]')?.focus({ preventScroll: true });
            return;
        }
        const button = event.target.closest('[data-action]');
        if (!button || button.disabled) return;
        const index = Number(button.dataset.index);
        switch (button.dataset.action) {
        case 'start':
            mode = draft.clubStepDone || getSelectedClub() ? 'edit' : 'club';
            render({ top: true });
            break;
        case 'edit-map':
            mode = 'edit';
            render({ top: true });
            break;
        case 'pick-club':
            mode = 'club';
            render({ top: true });
            break;
        case 'skip-club':
            continueToBooks();
            break;
        case 'choose-club': {
            const clubId = root.querySelector('#thinking-club-select').value;
            if (!selectCatalogClub(clubId)) {
                root.querySelector('[data-club-feedback]').textContent = 'Проверьте выбранный клуб в профиле.';
                break;
            }
            continueToBooks();
            openClub(clubId, { books: true });
            break;
        }
        case 'club-books':
            continueToBooks();
            openClub(button.dataset.clubId, { books: true });
            break;
        case 'my-map':
            mode = 'result';
            location.hash = '#thinking';
            break;
        case 'own':
            if (publicShelf) draft.referred = true;
            save();
            publicShelf = null;
            history.replaceState(null, '', '#thinking-start');
            mode = draft.clubStepDone || getSelectedClub() ? 'edit' : 'club';
            render({ top: true });
            break;
        case 'suggestion': {
            const book = suggestions[index];
            if (book) chooseBook(book);
            break;
        }
        case 'retry-analysis':
            if (books[index]) annotateBook(books[index], true);
            break;
        case 'open-club':
            openClub(button.dataset.clubId);
            break;
        case 'rate':
            if (books[index]) showRating(books[index]);
            break;
        case 'edit':
            editing = books[index] ?? null;
            render({ focusTitle: Boolean(editing) });
            break;
        case 'cancel':
            editing = null;
            render({ focusTitle: true });
            break;
        case 'remove': {
            const book = books[index];
            if (!book) return;
            draft.books = draft.books.filter(item => bookKey(item) !== bookKey(book));
            draft.changedAt = new Date().toISOString();
            editing = null;
            save();
            render();
            window.dispatchEvent(new Event('mapReactionUpdated'));
            break;
        }
        case 'finish':
            if (scoredBooks(visibleBooks(), library.axesFor).length < MIN_BOOKS) return;
            draft.finishedAt ||= new Date().toISOString();
            mode = 'result';
            if (location.hash === '#thinking-start') history.replaceState(null, '', '#thinking');
            save();
            render({ top: true });
            break;
        case 'poster':
            button.disabled = true;
            try {
                if (!await downloadPoster(ratedBooks(visibleBooks()), root.querySelector('[data-chart]'))) notify('Постер не удалось скачать. Попробуйте снова.');
            } catch {
                notify('Постер не удалось скачать. Попробуйте снова.');
            } finally {
                button.disabled = false;
            }
            break;
        case 'select-books':
            ratedBooks(draft.books).forEach(book => { book.showBook = true; });
            root.querySelectorAll('[data-setting="showBook"]').forEach(input => { input.checked = true; });
            save();
            updateSharing();
            break;
        case 'share': {
            const payload = makePublicShelf(draft);
            if (!payload) return;
            const version = ++shareVersion;
            try {
                const token = await encodeShelf(payload);
                if (version !== shareVersion) return;
                shareUrl = new URL(PUBLIC_PREFIX + token, location.href).href;
                draft.linkCreated = true;
                save();
                root.querySelector('#thinking-share-link').value = shareUrl;
                root.querySelector('#thinking-share-output').hidden = false;
                root.querySelector('#thinking-share-link').focus();
                root.querySelector('#thinking-share-link').select();
            } catch {
                notify('Не удалось создать ссылку.');
            }
            break;
        }
        case 'copy':
            if (!shareUrl) return;
            try {
                await navigator.clipboard.writeText(shareUrl);
                notify('Ссылка скопирована.');
            } catch {
                root.querySelector('#thinking-share-link').select();
                notify('Ссылка выделена. Её можно скопировать.');
            }
            break;
        case 'native-share':
            if (!shareUrl) return;
            if (!navigator.share) {
                root.querySelector('[data-action="copy"]').click();
                return;
            }
            try {
                await navigator.share({ title: 'Моя интеллектуальная карта', url: shareUrl });
            } catch (error) {
                if (error.name !== 'AbortError') notify('Поделиться можно через копирование ссылки.');
            }
            break;
        case 'research':
            if (!draft.researchAllowed) return;
            downloadBlob(new Blob([JSON.stringify({
                books: ratedBooks(draft.books).map(({ title, author, tags, theme, reaction }) => ({ title, author, tags, theme, reaction })),
                role: draft.person.role.trim(), company: draft.person.company.trim(),
                finishedAt: draft.finishedAt, changedAt: draft.changedAt, referred: draft.referred,
                linkCreated: draft.linkCreated,
            }, null, 2)], { type: 'application/json;charset=utf-8' }), 'анкета-книжные-влияния.json');
            break;
        }
    });

    window.addEventListener('mapAccountChanged', () => {
        epoch++;
        forecastStep = 0;
        clearTimeout(timer);
        owner = getAccountId();
        busy = retry = failed = synced = false;
        editing = rating = null;
        dialog.close();
        clearTimeout(poll);
        poll = null;
        annotationRequests.clear();
        attempted.clear();
        draft = readLocal();
        mode = draft.finishedAt ? (scoredBooks(readQueue(draft, library), library.axesFor).length ? 'result' : 'edit') : 'landing';
        route();
        requestSync();
    });
    window.addEventListener('mapSyncRequested', () => requestSync());
    window.addEventListener('profileUpdated', () => {
        refreshBookmarks?.();
        if (!publicShelf && root.closest('.m-page')?.classList.contains('active')) resumeAnalysis();
        if (!publicShelf && mode === 'landing') return render();
        const previous = books;
        refreshQueue();
        if (featuredReader(publicShelf)) return render({ restoreStar: selectedStar });
        if (publicShelf || mode !== 'result') return;
        if (previous.length !== books.length || books.some((book, i) =>
            bookKey(book) !== bookKey(previous[i]) || book.reaction !== previous[i].reaction)) return render();
        const next = profilePlans(books);
        const keys = JSON.stringify(next.map(bookKey));
        if (keys === forecastKeys) return;
        if (!refreshOrder?.(next)) return render();
        forecastKeys = keys;
    });
    window.addEventListener('selectedClubUpdated', () => {
        if (publicShelf) return;
        if (mode === 'club') {
            if (getSelectedClub()) mode = 'edit';
            render();
        } else if (mode === 'edit') {
            const slot = root.querySelector('[data-club-action]');
            if (slot) slot.innerHTML = clubAction();
        }
    });
    window.addEventListener('hashchange', route);
    route();
    requestSync();
    return {
        activate: () => {
            if (!location.hash.startsWith(PUBLIC_PREFIX)) resumeAnalysis();
        },
        getReaction: book => books.find(item => bookKey(item) === bookKey(book))?.reaction ?? '',
        rateClubBook: book => showRating(book),
        axesFor: library.axesFor,
        getReadingTaste: () => summarizeReadingAxes(visibleBooks(), library.axesFor, reactionWeight),
    };
}
