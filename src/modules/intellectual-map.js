import { getDB } from '@db';
import { isBookDiscussion, normalizeTitle } from '../data/reading-rankings.js';
import {
    MIN_BOOKS, MAX_BOOKS, THEMES, bookKey, cleanDraft, decodeShelf, encodeShelf, exampleBooks,
    makePublicShelf, profileDescription, readingList, recommendBooks, themeGroups,
} from '../data/intellectual-map.js';
import { drawConstellation, downloadBlob, downloadPoster } from './constellation.js';
import '../intellectual-map.css';

const KEY = 'bookuniverse_intellectual_map_v1';
const PUBLIC_PREFIX = '#shelf=';
const esc = (value = '') => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const checked = value => value ? ' checked' : '';
const disabled = value => value ? ' disabled' : '';
const themeOptions = (selected = '') => '<option value="">Выберите тему</option>' +
    Object.entries(THEMES).map(([id, theme]) => `<option value="${id}"${id === selected ? ' selected' : ''}>${theme.name}</option>`).join('');
const icon = name => `<i class="ph ph-${name}" aria-hidden="true"></i>`;

export function isIntellectualMapLink() {
    return ['#thinking', '#thinking-start'].includes(location.hash) || location.hash.startsWith(PUBLIC_PREFIX);
}

function readDraft() {
    try {
        return cleanDraft(JSON.parse(localStorage.getItem(KEY)));
    } catch {
        return cleanDraft();
    }
}

function catalogBooks() {
    const books = new Map(readingList.map(book => [bookKey(book), book]));
    for (const book of getDB().books) {
        if (!book.author || !book.title || !isBookDiscussion(book)) continue;
        const key = bookKey(book);
        if (!books.has(key)) books.set(key, { title: book.title, author: book.author });
    }
    return [...books.values()];
}

function bookCount(n) {
    return `${n} ${n === 1 ? 'книга' : n >= 2 && n <= 4 ? 'книги' : 'книг'}`;
}

function legend(books) {
    return themeGroups(books).map(({ name, color, books: items }) =>
        `<li style="--star-color:${color}"><span class="thinking-dot"></span>${name}<span class="thinking-legend-count">${items.length}</span></li>`).join('');
}

function starChart(books) {
    return `<figure class="thinking-chart">
        <div class="thinking-sky" data-chart aria-label="Книги на карте в виде звёзд"></div>
        <ul class="thinking-legend" aria-label="Темы на карте">${legend(books)}</ul>
        <figcaption class="thinking-star-detail" id="thinking-star-detail" aria-live="polite">
            Нажмите на звезду, чтобы узнать, какая это книга.
        </figcaption>
    </figure>`;
}

function topHeading(title, description, extra = '') {
    return `<header class="thinking-section-head">
        <div><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div>${extra}
    </header>`;
}

function landing(draft) {
    const description = draft.books.length ? `В черновике уже ${bookCount(draft.books.length)}.` :
        'Выберите 7–15 книг, которые повлияли на ваши взгляды и решения. Мы соберём из них созвездия, постер и три рекомендации.';
    return `<div class="thinking-landing">
        <div class="thinking-intro">
            <p class="thinking-brand">Авиарежим · Интеллектуальные биографии</p>
            <h2>Из чего состоит<br>ваше мышление?</h2>
            <p class="thinking-lede">${description}</p>
            <button type="button" class="thinking-primary" data-action="start">${draft.books.length ?
                'Продолжить карту' : 'Собрать свою интеллектуальную карту'} ${icon('arrow-right')}</button>
        </div>
        <figure class="thinking-preview">
            <div class="thinking-sky" data-preview aria-label="Пример карты из девяти книг"></div>
            <figcaption><span>Пример интеллектуальной карты</span><ul class="thinking-legend">${legend(exampleBooks)}</ul></figcaption>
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
            <div><label for="thinking-book-author">Автор</label><input id="thinking-book-author" name="author" placeholder="Имя автора" maxlength="90" value="${esc(book?.author)}" required></div>
            <div><label for="thinking-book-theme">Главная тема</label><select id="thinking-book-theme" name="theme" required>${themeOptions(book?.theme)}</select></div>
            <div><label for="thinking-book-impact">Сила влияния</label><select id="thinking-book-impact" name="impact">
                ${['Заметная', 'Сильная', 'Определяющая'].map((label, i) =>
                    `<option value="${i + 1}"${i + 1 === (book?.impact ?? 2) ? ' selected' : ''}>${label}</option>`).join('')}
            </select></div>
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

function editPage(draft, editing) {
    const total = draft.books.length;
    const left = Math.max(0, MIN_BOOKS - total);
    return `<div class="thinking-flow">
        ${topHeading('Книги, которые вас сформировали', 'У каждой книги выберите главную тему и силу влияния.',
            `<span class="thinking-progress" aria-label="Добавлено ${total} из ${MAX_BOOKS} книг">${total}<span> / ${MAX_BOOKS}</span></span>`)}
        <div class="thinking-build-grid">
            <section class="thinking-panel thinking-entry" aria-label="Добавление книги">
                ${total < MAX_BOOKS || editing !== null ? editForm(draft.books[editing]) :
                    '<p class="thinking-muted">На карте уже 15 книг. Можно отредактировать любую из них.</p>'}
            </section>
            <section class="thinking-panel thinking-book-list">
                <h3>Мои книги</h3>
                ${total ? `<ol>${draft.books.map((book, index) => `<li>
                    <span class="thinking-dot" style="--star-color:${THEMES[book.theme].color}"></span>
                    <div><strong>${esc(book.title)}</strong><span>${esc(book.author)} · ${THEMES[book.theme].name}</span></div>
                    <button type="button" class="thinking-icon-btn" data-action="edit" data-index="${index}" aria-label="Изменить «${esc(book.title)}»">${icon('pencil-simple')}</button>
                    <button type="button" class="thinking-icon-btn" data-action="remove" data-index="${index}" aria-label="Убрать «${esc(book.title)}»">${icon('x')}</button>
                </li>`).join('')}</ol>` : '<p class="thinking-muted">Здесь появятся книги, которые вы добавите.</p>'}
                <div class="thinking-build-action">
                    <button type="button" class="thinking-primary" data-action="finish"${disabled(left)}>${icon('asterisk')} Построить карту</button>
                    ${left ? `<p class="thinking-muted">Для карты нужно добавить ещё ${bookCount(left)}.</p>` : ''}
                </div>
            </section>
        </div>
    </div>`;
}

function publicControls(draft) {
    return `<details class="thinking-panel thinking-settings" id="thinking-public">
        <summary>Публичная книжная полка</summary>
        <div class="thinking-settings-body">
            <label class="thinking-check"><input type="checkbox" data-setting="publicAllowed"${checked(draft.publicAllowed)}> Разрешаю создать публичную ссылку</label>
            <p class="thinking-muted">Ссылка открывает копию выбранной полки. У каждого, кому её переслали, останется доступ к этой копии.</p>
            <fieldset class="thinking-public-options"${disabled(!draft.publicAllowed)}>
                <legend>Что показать по ссылке</legend>
                <label class="thinking-check"><input type="checkbox" data-setting="showPerson"${checked(draft.showPerson)}> Имя, должность и компания</label>
                <button type="button" class="thinking-quiet" data-action="select-books">Отметить все книги</button>
                ${draft.books.map(({ title, note, showBook, showNote }, index) => `<div class="thinking-public-book">
                    <label class="thinking-check"><input type="checkbox" data-setting="showBook" data-index="${index}"${checked(showBook)}> ${esc(title)}</label>
                    ${note ? `<label class="thinking-check thinking-note-opt"><input type="checkbox" data-setting="showNote" data-index="${index}"${checked(showNote)}${disabled(!showBook)}> Показать комментарий</label>` : ''}
                </div>`).join('')}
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

function results(draft) {
    const recommendations = recommendBooks(draft.books);
    return `<div class="thinking-flow thinking-result">
        ${topHeading('Моя интеллектуальная карта', bookCount(draft.books.length),
            '<button type="button" class="thinking-quiet" data-action="edit-map">Изменить книги</button>')}
        <div class="thinking-result-grid">
            ${starChart(draft.books)}
            <aside class="thinking-result-aside">
                <section class="thinking-panel"><h3>Читательский профиль</h3><p>${esc(profileDescription(draft.books))}</p>
                    <button type="button" class="thinking-primary" data-action="poster">${icon('download-simple')} Скачать постер PNG</button>
                    <p class="thinking-muted">На постере будут названия всех книг карты.</p>
                </section>
                <section class="thinking-panel thinking-recommendations"><h3>Три книги дальше</h3>
                    <ol>${recommendations.map(book => `<li><span class="thinking-dot" style="--star-color:${THEMES[book.theme].color}"></span>
                        <div><strong>${esc(book.title)}</strong><span>${esc(book.author)} · ${THEMES[book.theme].name}</span></div></li>`).join('')}</ol>
                </section>
            </aside>
        </div>
        <div class="thinking-settings-grid">
            <details class="thinking-panel thinking-settings">
                <summary>О себе</summary>
                <div class="thinking-settings-body">
                    <p class="thinking-muted">Необязательные поля. Можно отдельно разрешить их показ на полке.</p>
                    <div class="thinking-person-fields">
                        ${[['name', 'Имя'], ['role', 'Должность'], ['company', 'Компания']].map(([key, label]) =>
                            `<label>${label}<input data-person="${key}" maxlength="90" value="${esc(draft.person[key])}"></label>`).join('')}
                    </div>
                </div>
            </details>
            ${publicControls(draft)}
            <details class="thinking-panel thinking-settings">
                <summary>Участие в исследовании</summary>
                <div class="thinking-settings-body">
                    <label class="thinking-check"><input type="checkbox" data-setting="researchAllowed"${checked(draft.researchAllowed)}> Согласен поделиться данными для исследования</label>
                    <p class="thinking-muted">Можно скачать анкету и самостоятельно передать исследователям. В файле будут книги, темы, сила влияния, должность и компания, если заполнены.</p>
                    <button type="button" class="thinking-secondary" data-action="research"${disabled(!draft.researchAllowed)}>${icon('file-arrow-down')} Скачать анкету</button>
                </div>
            </details>
        </div>
    </div>`;
}

function visitorPage(shelf) {
    const { name, role, company } = shelf.person;
    return `<div class="thinking-flow thinking-result">
        <p class="thinking-brand">Авиарежим · Интеллектуальные биографии</p>
        ${topHeading(name ? `Интеллектуальная карта · ${esc(name)}` : 'Интеллектуальная карта',
            [role, company, bookCount(shelf.books.length)].filter(Boolean).map(esc).join(' · '),
            '<button type="button" class="thinking-primary" data-action="own">Собрать свою карту</button>')}
        ${starChart(shelf.books)}
        <section class="thinking-panel thinking-book-list"><h3>Книжная полка</h3>
            <ol>${shelf.books.map(book => `<li>
                <span class="thinking-dot" style="--star-color:${THEMES[book.theme].color}"></span>
                <div><strong>${esc(book.title)}</strong><span>${esc(book.author)} · ${THEMES[book.theme].name}</span>
                ${book.note ? `<p>${esc(book.note)}</p>` : ''}</div>
            </li>`).join('')}</ol>
        </section>
    </div>`;
}

export function initIntellectualMap() {
    const root = document.getElementById('thinking-content');
    if (!root) return;
    const draft = readDraft();
    let catalog;
    let suggestions = [];
    let mode = draft.finishedAt && draft.books.length >= MIN_BOOKS ? 'result' : 'landing';
    let editing = null;
    let publicShelf;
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

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(draft));
        } catch {
            notify('На этом устройстве черновик не сохранился.');
        }
    }

    function render({ focusTitle = false, top = false } = {}) {
        shareUrl = '';
        shareVersion++;
        root.innerHTML = publicShelf ? visitorPage(publicShelf) : mode === 'result' ? results(draft) :
            mode === 'edit' ? editPage(draft, editing) : landing(draft);
        if (root.querySelector('[data-preview]')) drawConstellation(root.querySelector('[data-preview]'), exampleBooks);
        if (root.querySelector('[data-chart]')) {
            drawConstellation(root.querySelector('[data-chart]'), publicShelf?.books ?? draft.books, book => {
                root.querySelector('#thinking-star-detail').innerHTML =
                    `<strong>${esc(book.title)}</strong><span>${esc(book.author)} · ${THEMES[book.theme].name}</span>${book.note ? `<p>${esc(book.note)}</p>` : ''}`;
            });
        }
        if (focusTitle) root.querySelector('#thinking-book-title')?.focus();
        if (top) root.closest('.m-page').scrollTop = 0;
    }

    async function route() {
        const current = ++routeVersion;
        publicShelf = null;
        if (location.hash.startsWith(PUBLIC_PREFIX)) {
            render();
            const result = await decodeShelf(location.hash.slice(PUBLIC_PREFIX.length));
            if (current !== routeVersion) return;
            publicShelf = result;
            if (!result) notify('Эта ссылка на полку повреждена или неполная.');
        } else if (location.hash === '#thinking-start') {
            mode = 'edit';
        }
        render({ top: true });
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

    root.addEventListener('input', event => {
        const input = event.target;
        if (input.dataset.person) {
            draft.person[input.dataset.person] = input.value.slice(0, 90);
            save();
            updateSharing();
        }
        if (input.id !== 'thinking-book-title') return;
        const query = normalizeTitle(input.value);
        const list = root.querySelector('#thinking-suggestions');
        catalog ??= catalogBooks();
        suggestions = query.length < 2 ? [] : catalog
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
        const formData = new FormData(event.target);
        const book = {
            title: formData.get('title').trim(), author: formData.get('author').trim(),
            theme: formData.get('theme'), impact: Number(formData.get('impact')), note: formData.get('note').trim(),
            showBook: draft.books[editing]?.showBook ?? false,
            showNote: draft.books[editing]?.showNote ?? false,
        };
        const feedback = root.querySelector('#thinking-form-feedback');
        if (!book.title || !book.author || !Object.hasOwn(THEMES, book.theme)) {
            feedback.textContent = 'Заполните название, автора и тему.';
            return;
        }
        if (draft.books.some((item, index) => index !== editing && bookKey(item) === bookKey(book))) {
            feedback.textContent = 'Эта книга уже есть на карте.';
            return;
        }
        if (editing === null) {
            if (draft.books.length >= MAX_BOOKS) return;
            draft.books.push(book);
        } else draft.books[editing] = book;
        editing = null;
        draft.changedAt = new Date().toISOString();
        save();
        render({ focusTitle: true });
    });

    root.addEventListener('click', async event => {
        const button = event.target.closest('[data-action]');
        if (!button || button.disabled) return;
        const index = Number(button.dataset.index);
        switch (button.dataset.action) {
        case 'start':
        case 'edit-map':
            mode = 'edit';
            render({ focusTitle: true, top: true });
            break;
        case 'own':
            if (publicShelf) draft.referred = true;
            save();
            publicShelf = null;
            history.replaceState(null, '', '#thinking-start');
            mode = 'edit';
            render({ focusTitle: true, top: true });
            break;
        case 'suggestion': {
            const book = suggestions[index];
            const form = root.querySelector('#thinking-book-form');
            form.elements.title.value = book.title;
            form.elements.author.value = book.author;
            if (book.theme) form.elements.theme.value = book.theme;
            root.querySelector('#thinking-suggestions').hidden = true;
            form.elements.theme.focus();
            break;
        }
        case 'edit':
            editing = index;
            render({ focusTitle: true });
            break;
        case 'cancel':
            editing = null;
            render({ focusTitle: true });
            break;
        case 'remove':
            draft.books.splice(index, 1);
            draft.changedAt = new Date().toISOString();
            editing = null;
            save();
            render();
            break;
        case 'finish':
            if (draft.books.length < MIN_BOOKS) return;
            draft.finishedAt ||= new Date().toISOString();
            mode = 'result';
            if (location.hash === '#thinking-start') history.replaceState(null, '', '#thinking');
            save();
            render({ top: true });
            break;
        case 'poster':
            button.disabled = true;
            try {
                if (!await downloadPoster(draft.books)) notify('Постер не удалось скачать. Попробуйте снова.');
            } catch {
                notify('Постер не удалось скачать. Попробуйте снова.');
            } finally {
                button.disabled = false;
            }
            break;
        case 'select-books':
            draft.books.forEach(book => { book.showBook = true; });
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
                books: draft.books.map(({ title, author, theme, impact }) => ({ title, author, theme: THEMES[theme].name, impact })),
                role: draft.person.role.trim(), company: draft.person.company.trim(),
                finishedAt: draft.finishedAt, changedAt: draft.changedAt, referred: draft.referred,
                linkCreated: draft.linkCreated,
            }, null, 2)], { type: 'application/json;charset=utf-8' }), 'анкета-книжные-влияния.json');
            break;
        }
    });

    window.addEventListener('hashchange', route);
    route();
}
