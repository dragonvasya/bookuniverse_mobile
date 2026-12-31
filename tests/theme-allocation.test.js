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
    assert.deepEqual(topics({ мастерство: 3 }), ['Самореализация', 'Творчество']);
    assert.deepEqual(topics({ эксперимент: 5 }), ['Наука', 'Психология и взросление']);
    assert.deepEqual(topics({ рациональность: 5 }), ['Психология и взросление']);
    assert.ok(bookThemeScores({ рациональность: 5, стратегия: 4 }).Лидерство);
    const tags = suggestBookTags('Потеря близкого человека и конфликт поколений');
    assert.ok(tags.утрата && tags.поколения);
});

test('risk strengthens only supported topics and never implies the future', () => {
    for (const [tag, theme] of [['война', 'История и цивилизации'], ['инвестиции', 'Бизнес и экономика'],
        ['экспедиция', 'Приключения']]) {
        const base = { [tag]: 4, совесть: 5 };
        const scores = bookThemeScores({ ...base, риск: 5 });
        assert.ok(scores[theme] > bookThemeScores(base)[theme]);
        assert.deepEqual(Object.keys(scores).sort(), [theme, 'Мораль'].sort());
    }
    assert.deepEqual(topics({ эпоха: 5, риск: 5, личность: 4 }), ['История и цивилизации', 'Психология и взросление']);
    assert.deepEqual(bookThemeScores({ риск: 5, эпоха: 5, личность: 4 }), bookThemeScores({ эпоха: 5, личность: 4 }));
    assert.deepEqual(bookThemeScores({ риск: 5 }), {});
});

test('old links and personal maps use merged themes even without original tags', async () => {
    const old = ['История', 'Цивилизации', 'Взросление', 'Психология'].map(theme =>
        ({ title: theme, theme, reaction: 'liked' }));
    const expected = ['История и цивилизации', 'История и цивилизации',
        'Психология и взросление', 'Психология и взросление'];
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
