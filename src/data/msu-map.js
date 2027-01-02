import { msuSeason } from './db.js';
import { msuReadings } from './msu-reading.js';
import { openBookLibrary } from './book-library.js';
import { bookThemeScores, rankedThemes } from './book-themes.js';

const catalogue = openBookLibrary(null);
export const msuMap = {
    hash: '#shelf=msu-2026',
    shortName: 'МГУ',
    linkName: 'книжного клуба МГУ · 2026',
    shelf: {
        person: {name:'Книжный клуб МГУ · 2026'},
        introduction: 'Читатели выбрали две книги года — «Воскресение» и «Убить дракона». Лучшей встречей стало обсуждение романа «На маяк». Нажмите на звезду, чтобы узнать о книге.',
        scoring: {maximum:5, explanation:'По итогам голосования каждая из двух книг года получила вес 5, книга лучшей встречи — 4, остальные прочитанные книги — по 1. Число голосов клуб не публиковал в итоговом сообщении.'},
        books: msuSeason.map(book => {
            const {title,author,id,isBestOfClub,isBestMeeting}=book;
            const tags = catalogue.lookup(book).tags;
            return {
                title,author,tags,theme:rankedThemes(bookThemeScores(tags))[0][0],
                story:msuReadings[id][0],
                contextLabel:isBestOfClub ? 'Лучшая книга 2026 года' : isBestMeeting ? 'Лучшая встреча 2026 года' : 'Книжный клуб МГУ · 2026',
                editorialScore:isBestOfClub ? 5 : isBestMeeting ? 4 : 1
            };
        }).sort((a,b)=>b.editorialScore-a.editorialScore)
    }
};
