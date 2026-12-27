import { BOOK_ANNOTATIONS } from './book-library-seed.js';
import { bookThemeScores, rankedThemes } from './book-themes.js';

// Keep editorial reactions separate from the catalogue's shared theme annotations.
const selections = [
    ['Приключения Гекльберри Финна', 'changed', 'В школе эта книга помогла Куперу понять, что он любит читать. Путешествие по реке погрузило его в другую эпоху.'],
    ['Лолита', 'liked', 'Купера восхитило, как Набоков владел английским языком.'],
    ['Любовь гика', 'liked', 'За фантастическими обстоятельствами жизни семьи Купер увидел людей, чьи чувства ему понятны.'],
    ['Дорога перемен', 'liked', 'Купера увлекло, с какой точностью Йейтс передал жизнь американского пригорода.'],
    ['Кровавый меридиан', 'liked', 'Среди ярких персонажей Маккарти Купер особенно выделил судью Холдена.'],
    ['Невыносимая лёгкость бытия', 'changed', 'Купер по-новому увидел возможности романа благодаря его композиции и тому, как авторский голос звучит в историях персонажей.'],
    ['Путь к Горе Дождей', 'liked', 'В прозе Момадэя Куперу особенно близки поэтический ритм и музыкальность.'],
    ['The Lone Ranger and Tonto Fistfight in Heaven', 'liked', 'Рассказы помогли Куперу понять переживания героев из числа коренных жителей США.'],
    ['Щедрое дерево', 'changed', 'В детстве Купера глубоко тронула печаль этой простой истории об отношениях мальчика и дерева.'],
    ['Источник', 'liked', 'Купера впечатлили характеры героев, особенно архитектора Говарда Рорка.'],
];

export const cooper = {
    person: { name: 'Брэдли Купер', role: 'Любимые книги по авторской подборке', company: 'The Daily Beast, 2012' },
    books: selections.map(([title, reaction, reason]) => {
        const [, author, tags] = BOOK_ANNOTATIONS.find(([name]) => name === title);
        const theme = rankedThemes(bookThemeScores(tags))[0][0];
        const note = (reaction === 'changed' ? '5 баллов. ' : '2 балла. ') + reason;
        return { title, author, tags, theme, reaction, note };
    }),
};
