import { msuSeason, msuArchive } from './db.js';
import { msuReadings } from './msu-reading.js';
import { openBookLibrary } from './book-library.js';
import { bookThemeScores, rankedThemes } from './book-themes.js';

const catalogue = openBookLibrary(null);
export const msuMap = {
    hash: '#shelf=msu',
    shortName: 'МГУ',
    linkName: 'книжного клуба МГУ',
    shelf: {
        person: {name:'Книжный клуб МГУ'},
        introduction: 'В 2026 году читатели выбрали две книги года — «Воскресение» и «Убить дракона». Лучшей встречей стало обсуждение романа «На маяк». Нажмите на звезду, чтобы узнать о книге.',
        scoring: {maximum:5, explanation:'По итогам голосования 2026 года каждая из двух книг года получила вес 5, книга лучшей встречи — 4, остальные прочитанные книги — по 1. Число голосов клуб не публиковал в итоговом сообщении.'},
        years: {
            '2026': '13 книг с указанным годом чтения. Веса учитывают голосование за 2026 год.',
            'Без даты': 'Год чтения этих книг в архиве не указан. Каждая книга учтена один раз с одинаковым весом.'
        },
        allYearsLabel: 'Вся история клуба. Книги без даты включены в общий расчёт.',
        books: [...msuSeason, ...msuArchive].map(book => {
            const {title,author,id,isBestOfClub,isBestMeeting}=book;
            const tags = catalogue.lookup(book).tags;
            return {
                title,author,tags,theme:rankedThemes(bookThemeScores(tags))[0][0],
                year:book.story ? 'Без даты' : '2026',
                story:book.story ?? msuReadings[id][0],
                contextLabel:isBestOfClub ? 'Лучшая книга 2026 года' : isBestMeeting ? 'Лучшая встреча 2026 года' : book.story ? 'Книжный клуб МГУ · Архив' : 'Книжный клуб МГУ · 2026',
                editorialScore:isBestOfClub ? 5 : isBestMeeting ? 4 : 1
            };
        }).sort((a,b)=>b.editorialScore-a.editorialScore)
    }
};
