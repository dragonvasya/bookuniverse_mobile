import { normalizeTitle } from './reading-rankings.js';

export const MIN_BOOKS = 7;
export const MAX_BOOKS = 15;

export const THEMES = {
    self: { name: 'Свой путь', color: '#e1a4ff', detail: 'поиск призвания, характер и личные перемены' },
    people: { name: 'Отношения', color: '#ffac9e', detail: 'близость, семья и то, как мы понимаем других' },
    work: { name: 'Работа и решения', color: '#f4cd85', detail: 'работа, стратегия и решения в условиях неопределённости' },
    society: { name: 'Общество', color: '#8fcaff', detail: 'власть, свобода и устройство общества' },
    ideas: { name: 'Наука и будущее', color: '#86e5d0', detail: 'познание, технологии и представления о будущем' },
    art: { name: 'Творчество', color: '#b8adff', detail: 'воображение, искусство и мастерство' },
};

const READING_LIST = {
    self: [
        ['Сказать жизни «Да!»', 'Виктор Франкл'], ['Стоунер', 'Джон Уильямс'],
        ['Мартин Иден', 'Джек Лондон'], ['Сиддхартха', 'Герман Гессе'],
        ['Бегущая с волками', 'Кларисса Пинкола Эстес'], ['Демиан', 'Герман Гессе'],
    ],
    people: [
        ['Искусство любить', 'Эрих Фромм'], ['Маленький принц', 'Антуан де Сент-Экзюпери'],
        ['Анна Каренина', 'Лев Толстой'], ['К востоку от Эдема', 'Джон Стейнбек'],
        ['Гордость и предубеждение', 'Джейн Остин'], ['Убить пересмешника', 'Харпер Ли'],
    ],
    work: [
        ['Думай медленно… решай быстро', 'Даниэль Канеман'], ['Антихрупкость', 'Нассим Николас Талеб'],
        ['Атомные привычки', 'Джеймс Клир'], ['Цель', 'Элияху Голдратт'],
        ['Спроси маму', 'Роб Фитцпатрик'], ['От хорошего к великому', 'Джим Коллинз'],
    ],
    society: [
        ['1984', 'Джордж Оруэлл'], ['Мы', 'Евгений Замятин'], ['Скотный двор', 'Джордж Оруэлл'],
        ['Государь', 'Никколо Макиавелли'], ['Трудно быть богом', 'Аркадий и Борис Стругацкие'],
        ['Истоки тоталитаризма', 'Ханна Арендт'],
    ],
    ideas: [
        ['Солярис', 'Станислав Лем'], ['Задача трёх тел', 'Лю Цысинь'], ['Контакт', 'Карл Саган'],
        ['Основание', 'Айзек Азимов'], ['Краткая история времени', 'Стивен Хокинг'],
        ['Клара и Солнце', 'Кадзуо Исигуро'],
    ],
    art: [
        ['Путь художника', 'Джулия Кэмерон'], ['Мастер и Маргарита', 'Михаил Булгаков'],
        ['Источник', 'Айн Рэнд'], ['Письма к молодому поэту', 'Райнер Мария Рильке'],
        ['Кради как художник', 'Остин Клеон'], ['Как устроено искусство', 'Уилл Гомперц'],
    ],
};

export const readingList = Object.entries(READING_LIST).flatMap(([theme, books]) =>
    books.map(([title, author]) => ({ title, author, theme })));

export const exampleBooks = ['self', 'self', 'people', 'people', 'people', 'work', 'work', 'ideas', 'ideas']
    .map((theme, index) => ({ ...readingList.filter(book => book.theme === theme)[index % 6], impact: index % 3 + 1 }));

const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const hasTheme = id => Object.hasOwn(THEMES, id);
export const bookKey = ({ title, author }) => `${normalizeTitle(title)}|${normalizeTitle(author)}`;

function cleanBooks(books) {
    const unique = new Map();
    for (const item of Array.isArray(books) ? books.slice(0, MAX_BOOKS) : []) {
        if (!item || typeof item !== 'object') continue;
        const book = {
            title: text(item.title, 120),
            author: text(item.author, 90),
            theme: hasTheme(item.theme) ? item.theme : 'self',
            impact: [1, 2, 3].includes(item.impact) ? item.impact : 2,
            note: text(item.note, 220),
            showBook: item.showBook === true,
            showNote: item.showNote === true,
        };
        if (book.title && book.author) unique.set(bookKey(book), book);
    }
    return [...unique.values()];
}

function cleanPerson(person) {
    return {
        name: text(person?.name, 90),
        role: text(person?.role, 90),
        company: text(person?.company, 90),
    };
}

export function cleanDraft(source = {}) {
    return {
        books: cleanBooks(source?.books),
        person: cleanPerson(source?.person),
        publicAllowed: source?.publicAllowed === true,
        showPerson: source?.showPerson === true,
        researchAllowed: source?.researchAllowed === true,
        finishedAt: text(source?.finishedAt, 30),
        changedAt: text(source?.changedAt, 30),
        referred: source?.referred === true,
        linkCreated: source?.linkCreated === true,
    };
}

export function makePublicShelf(draft) {
    if (!draft.publicAllowed || draft.books.length < MIN_BOOKS) return null;
    const books = draft.books.filter(book => book.showBook).map(({ title, author, theme, impact, note, showNote }) =>
        ({ title, author, theme, impact, ...(showNote && note ? { note } : {}) }));
    if (!books.length) return null;
    return { books, person: draft.showPerson ? cleanPerson(draft.person) : {} };
}

const bytesToToken = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export async function encodeShelf(shelf) {
    const bytes = new TextEncoder().encode(JSON.stringify(shelf));
    if (typeof CompressionStream === 'function') {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
        return 'z' + bytesToToken(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
    return 'j' + bytesToToken(bytes);
}

export async function decodeShelf(token) {
    if (!/^[jz][a-zA-Z0-9_-]{2,18000}$/.test(token)) return null;
    try {
        let bytes = Uint8Array.from(atob(token.slice(1).replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0));
        if (token[0] === 'z') {
            const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
            const decoder = new TextDecoder();
            let decoded = '';
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                decoded += decoder.decode(value, { stream: true });
                if (decoded.length > 12000) {
                    await reader.cancel();
                    return null;
                }
            }
            bytes = new TextEncoder().encode(decoded + decoder.decode());
        }
        const source = JSON.parse(new TextDecoder().decode(bytes));
        const books = cleanBooks(source?.books);
        return books.length ? { books, person: cleanPerson(source?.person) } : null;
    } catch {
        return null;
    }
}

export function themeGroups(books) {
    const groups = new Map();
    books.forEach((book, index) => {
        if (!groups.has(book.theme)) groups.set(book.theme, { id: book.theme, books: [], score: 0, ...THEMES[book.theme] });
        const group = groups.get(book.theme);
        group.books.push({ ...book, index });
        group.score += book.impact;
    });
    return [...groups.values()].sort((a, b) => b.score - a.score);
}

export function profileDescription(books) {
    const [first, second] = themeGroups(books);
    if (!first) return '';
    const anchor = [...first.books].sort((a, b) => b.impact - a.impact)[0];
    const focus = `На этой карте больше всего веса у темы «${first.name}» (${first.detail}).`;
    const other = second ? ` Второе заметное созвездие — «${second.name}».` : '';
    return `${focus}${other} Среди ключевых книг — «${anchor.title}».`;
}

export function recommendBooks(books) {
    const used = new Set(books.map(book => normalizeTitle(book.title)));
    const groups = themeGroups(books);
    const available = id => readingList.filter(book => book.theme === id && !used.has(normalizeTitle(book.title)));
    const picks = [];
    for (const group of groups) {
        const candidate = available(group.id)[0];
        if (candidate) picks.push(candidate);
        if (picks.length === 3) return picks;
    }
    for (const id of new Set([...groups.map(group => group.id), ...Object.keys(THEMES)])) {
        for (const candidate of available(id)) {
            if (!picks.includes(candidate)) picks.push(candidate);
            if (picks.length === 3) return picks;
        }
    }
    return picks;
}
