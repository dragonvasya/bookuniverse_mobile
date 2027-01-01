import test from 'node:test';
import assert from 'node:assert/strict';
import { bookThemeScores, cleanTags, THEMES } from '../src/data/book-themes.js';
import { suggestBookTags } from '../src/data/book-annotation.js';
import { cleanDraft, decodeShelf, encodeShelf } from '../src/data/intellectual-map.js';
import { compareMaps } from '../src/data/map-comparison.js';

const topics = tags => Object.keys(bookThemeScores(tags)).sort();

test('each topic has a matching tag and aliases never double the weight', () => {
    assert.equal(Object.keys(THEMES).length, 22);
    for (const theme of Object.keys(THEMES)) {
        assert.deepEqual(topics({ [theme.toLowerCase()]: 5 }), [theme]);
    }
    assert.deepEqual(cleanTags({ потеря: 5, утрата: 3, поколение: 2, поколения: 4 }),
        { утрата: 5, поколения: 4 });
    assert.deepEqual(bookThemeScores({ потеря: 4, поколение: 5 }), bookThemeScores({ утрата: 4, поколения: 5 }));
    assert.deepEqual(topics({ мастерство: 3 }), ['Самореализация']);
    assert.deepEqual(topics({ эксперимент: 5 }), ['Наука', 'Психология']);
    assert.deepEqual(topics({ рациональность: 5 }), ['Психология']);
    assert.ok(bookThemeScores({ рациональность: 5, стратегия: 4 }).Лидерство);
    const tags = suggestBookTags('Потеря близкого человека и конфликт поколений');
    assert.ok(tags.утрата && tags.поколения);
});

test('risk strengthens only supported topics and never implies the future', () => {
    for (const [tag, theme] of [['война', 'История'], ['инвестиции', 'Бизнес'],
        ['экспедиция', 'Приключения']]) {
        const base = { [tag]: 4, совесть: 5 };
        const scores = bookThemeScores({ ...base, риск: 5 });
        assert.ok(scores[theme] > bookThemeScores(base)[theme]);
        assert.deepEqual(Object.keys(scores).sort(), [theme, 'Мораль'].sort());
    }
    assert.deepEqual(topics({ эпоха: 5, риск: 5, личность: 4 }), ['История', 'Психология']);
    assert.deepEqual(bookThemeScores({ риск: 5, эпоха: 5, личность: 4 }), bookThemeScores({ эпоха: 5, личность: 4 }));
    assert.deepEqual(bookThemeScores({ риск: 5 }), {});
});

test('old links and personal maps use merged themes even without original tags', async () => {
    const old = ['История', 'Цивилизации', 'Взросление', 'Психология', 'Творчество', 'art',
        'История и цивилизации', 'Психология и взросление', 'Творчество и дизайн', 'ИИ и технологии', 'Бизнес и экономика'].map(theme =>
        ({ title: theme, theme, reaction: 'liked' }));
    const expected = ['История', 'История',
        'Психология', 'Психология', 'Творчество', 'Творчество',
        'История', 'Психология', 'Творчество', 'Технологии', 'Бизнес'];
    const personal = cleanDraft({ books: old });
    const link = await decodeShelf(await encodeShelf({ books: old }));
    assert.deepEqual(personal.books.map(b => b.theme), expected);
    assert.equal(compareMaps(personal.books, link.books).overlap, 1);
    const island = { title: 'Остров сокровищ', author: 'Роберт Льюис Стивенсон',
        tags: { инициация: 5, риск: 4, доверие: 3, самостоятельность: 2 }, reaction: 'liked' };
    const [updated] = cleanDraft({ books: [island] }).books;
    assert.ok(updated.tags.приключения);
    assert.equal(updated.reaction, 'liked');
});

test('design keeps the appropriate secondary themes and resolves ambiguous tags', () => {
    const design = 'Творчество';
    assert.deepEqual(topics({ 'промышленный дизайн': 4, технология: 3, ответственность: 5 }), ['Мораль', design]);
    assert.deepEqual(topics({ 'проектирование интерфейсов': 5, 'пользовательский опыт': 4,
        ошибки: 3, эффективность: 2, коммуникация: 1 }), ['Психология', design, 'Технологии']);
    assert.deepEqual(topics({ реклама: 5 }), ['Бизнес', design]);
    assert.deepEqual(topics({ коммуникация: 4 }), ['Отношения']);
    assert.deepEqual(topics({ ответственность: 4, стратегия: 5 }), ['Лидерство', 'Мораль']);
    assert.deepEqual(suggestBookTags('Graphic design'), { 'графический дизайн': 3 });
    assert.deepEqual(suggestBookTags('Пользовательский опыт'), { 'пользовательский опыт': 3 });
    assert.deepEqual(suggestBookTags('Визуальная коммуникация'), { 'визуальная коммуникация': 3 });
    assert.ok(!suggestBookTags('Computer architecture').архитектура);
});

test('personal shelves refresh original design tags and keep manual edits', async () => {
    const { lebedev, previousLebedevTags } = await import('../src/data/lebedev.js');
    assert.equal(previousLebedevTags.size, 10);
    for (const book of lebedev.books.filter(b => previousLebedevTags.has(b.title))) {
        const old = { title: book.title, author: book.author, tags: previousLebedevTags.get(book.title), reaction: 'liked' };
        const [updated] = cleanDraft({ books: [old] }).books;
        assert.deepEqual(updated.tags, book.tags);
        assert.equal(updated.reaction, 'liked');
        const tags = { ...old.tags, любовь: 2 };
        assert.deepEqual(cleanDraft({ books: [{ ...old, tags }] }).books[0].tags, tags);
    }
});

test('historical context must be independent of memories, traditions and generations', () => {
    assert.deepEqual(topics({ память: 4 }), ['Психология']);
    assert.deepEqual(topics({ память: 4, поколения: 5, 'семейная травма': 4 }), ['Семья']);
    assert.deepEqual(topics({ поколения: 5, культура: 4 }), ['Общество']);
    assert.deepEqual(topics({ традиции: 4, религия: 4 }), ['Вера']);
    assert.deepEqual(topics({ традиции: 4, родители: 4 }), ['Семья']);
    assert.deepEqual(topics({ традиции: 4, культура: 4 }), ['Общество']);
    assert.deepEqual(topics({ память: 4, война: 4 }), ['История']);
    assert.deepEqual(topics({ поколения: 4, эпоха: 5 }), ['История']);
    assert.deepEqual(topics({ 'долгосрочное будущее': 5 }), ['Будущее']);
    assert.deepEqual(topics({ 'космические цивилизации': 4 }), ['Будущее', 'Приключения']);
    assert.deepEqual(topics(suggestBookTags('История метода остеопатии')), ['Самореализация']);
    for (const text of ['Космические цивилизации', 'Вымышленная война', 'Семейная память', 'Религиозные традиции']) {
        const themes = topics(suggestBookTags(text));
        assert.ok(themes.length && !themes.includes('История'), text);
    }
});

test('old catalogue annotations on private maps match revised professional profiles while edits survive', async () => {
    const { dashkiev, previousDashkievTags } = await import('../src/data/dashkiev.js');
    for (const [title, tags] of previousDashkievTags) {
        const book = dashkiev.shelf.books.find(b => b.title === title);
        const old = { title, author: book.author, tags, reaction: 'liked' };
        const [updated] = cleanDraft({ books: [old] }).books;
        assert.deepEqual(updated.tags, book.tags);
        assert.equal(updated.reaction, 'liked');
        const manual = { ...tags, любовь: 2 };
        assert.deepEqual(cleanDraft({ books: [{ ...old, tags: manual }] }).books[0].tags, manual);
    }
});

test('professional skill and personal expression need a creative subject to count toward creativity', () => {
    assert.deepEqual(topics({ мастерство: 5, самовыражение: 4 }), ['Самореализация', 'Свобода']);
    assert.deepEqual(topics({ мастерство: 5, дизайн: 4 }), ['Самореализация', 'Творчество']);
    assert.deepEqual(topics({ самовыражение: 4, искусство: 5 }), ['Свобода', 'Творчество']);
    for (const description of ['Творческий коллектив. Работа режиссёра и дружба на съёмках.',
        'Создание компании и искусство переговоров', 'Мастерство пилота и ответственность за пассажиров']) {
        assert.ok(!topics(suggestBookTags(description)).includes('Творчество'), description);
    }
    for (const description of ['Сценарное мастерство', 'Творческий процесс и создание фильма', 'Creative writing']) {
        assert.ok(topics(suggestBookTags(description)).includes('Творчество'), description);
    }
});
