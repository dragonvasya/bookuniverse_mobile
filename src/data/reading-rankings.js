export function normalizeShelfTitle(title) {
    if (!title) return '';
    const norm = title.trim().toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/["""''«»\u2018\u2019\u201c\u201d\u00ab\u00bb]/g, '')
        .replace(/\s+/g, ' ').trim();
    if (norm === 'агрессия, или так называемое зло') return 'агрессия. так называемое зло';
    return norm;
}

export function normalizeTitle(title) {
    const norm = normalizeShelfTitle(title).replace(/\s+\./g, '.');
    if (norm === 'скажи жизни да' || norm === 'скажи жизни да!' || norm === 'сказать жизни да' || norm === 'сказать жизни да!') {
        return 'сказать жизни да!';
    }
    return norm;
}

const AUTHOR_CANONICAL = {
    __proto__: null,
    'стругацкие': 'Аркадий и Борис Стругацкие',
    'а. и б. стругацкие': 'Аркадий и Борис Стругацкие',
    'братья стругацкие': 'Аркадий и Борис Стругацкие',
    'аркадий и борис стругацкие': 'Аркадий и Борис Стругацкие',
    'достоевский': 'Ф.М. Достоевский',
    'фёдор достоевский': 'Ф.М. Достоевский',
    'федор достоевский': 'Ф.М. Достоевский',
    'ф.м. достоевский': 'Ф.М. Достоевский',
    'булгаков': 'Михаил Булгаков',
    'михаил булгаков': 'Михаил Булгаков',
    'франкл': 'Виктор Франкл',
    'виктор франкл': 'Виктор Франкл',
    'ремарк': 'Эрих Мария Ремарк',
    'эрих мария ремарк': 'Эрих Мария Ремарк',
    'набоков': 'Владимир Набоков',
    'в.в. набоков': 'Владимир Набоков',
    'в. в. набоков': 'Владимир Набоков',
    'владимир набоков': 'Владимир Набоков',
    'драйзер': 'Теодор Драйзер',
    'теодор драйзер': 'Теодор Драйзер',
    'кундера': 'Милан Кундера',
    'м. кундера': 'Милан Кундера',
    'милан кундера': 'Милан Кундера',
    'шекспир': 'Уильям Шекспир',
    'у. шекспир': 'Уильям Шекспир',
    'уильям шекспир': 'Уильям Шекспир',
    'маркес': 'Габриэль Гарсиа Маркес',
    'габриэль гарсиа маркес': 'Габриэль Гарсиа Маркес',
    'гессе': 'Герман Гессе',
    'г. гессе': 'Герман Гессе',
    'герман гессе': 'Герман Гессе',
    'довлатов': 'Сергей Довлатов',
    'сергей довлатов': 'Сергей Довлатов',
    'исигуро': 'Кадзуо Исигуро',
    'кадзуо исигуро': 'Кадзуо Исигуро',
    'поляринов': 'Алексей Поляринов',
    'алексей поляринов': 'Алексей Поляринов',
    'пастернак': 'Борис Пастернак',
    'борис пастернак': 'Борис Пастернак',
    'гончаров': 'Иван Гончаров',
    'иван гончаров': 'Иван Гончаров',
    'айтматов': 'Чингиз Айтматов',
    'чингиз айтматов': 'Чингиз Айтматов',
    'брэдбери': 'Рэй Брэдбери',
    'рэй брэдбери': 'Рэй Брэдбери',
    'соколов': 'Саша Соколов',
    'саша соколов': 'Саша Соколов',
    'чехов': 'А.П. Чехов',
    'антон чехов': 'А.П. Чехов',
    'а.п. чехов': 'А.П. Чехов',
    'кафка': 'Франц Кафка',
    'франц кафка': 'Франц Кафка',
    'фолкнер': 'Уильям Фолкнер',
    'уильям фолкнер': 'Уильям Фолкнер',
    'фромм': 'Эрих Фромм',
    'эрих фромм': 'Эрих Фромм',
    'лермонтов': 'М.Ю. Лермонтов',
    'м.ю. лермонтов': 'М.Ю. Лермонтов',
    'толстой': 'Л.Н. Толстой',
    'лев толстой': 'Л.Н. Толстой',
    'лёв толстой': 'Л.Н. Толстой',
    'л.н. толстой': 'Л.Н. Толстой',
    'л. н. толстой': 'Л.Н. Толстой',
    'лев николаевич толстой': 'Л.Н. Толстой',
};

export function normalizeAuthorName(author) {
    if (!author) return '';
    const key = author.trim().toLowerCase();
    return AUTHOR_CANONICAL[key] || author.trim();
}

export function isBookDiscussion(book) {
    return !book.eventOnly && (Boolean(book.author?.trim()) || book.genreRibbon !== 'Спецформат');
}

export function calculateTopAuthors(db) {
    const clubsById = new Map(db.clubs.map(club => [club.id, club]));
    const authorMap = new Map();

    for (const book of db.books) {
        const author = normalizeAuthorName(book.author);
        const title = normalizeTitle(book.title);
        const club = clubsById.get(book.clubId);
        if (!isBookDiscussion(book) || !author || !title || !club) continue;

        const key = author.toLowerCase();
        if (!authorMap.has(key)) authorMap.set(key, { author, clubs: new Set(), titles: new Set() });
        const item = authorMap.get(key);
        item.clubs.add(club);
        item.titles.add(title);
    }

    return [...authorMap.values()]
        .filter(({ titles }) => titles.size > 1)
        .map(({ author, clubs, titles }) => ({
            author,
            clubs: [...clubs],
            totalClubs: clubs.size,
            totalBooks: titles.size
        }))
        .sort((a, b) => b.totalBooks - a.totalBooks || a.author.localeCompare(b.author, 'ru'));
}

export function calculatePopularBooks(db) {
    const clubsById = new Map(db.clubs.map(club => [club.id, club]));
    const citiesById = new Map(db.cities.map(city => [city.id, city]));
    const booksByTitle = new Map();

    for (const book of db.books) {
        const normKey = normalizeTitle(book.title);
        const club = clubsById.get(book.clubId);
        if (!isBookDiscussion(book) || !normKey || !club) continue;

        if (!booksByTitle.has(normKey)) {
            booksByTitle.set(normKey, {
                title: book.title.trim(),
                author: book.author || '',
                coverUrl: '',
                normKey,
                years: new Set(),
                clubs: new Map(),
                discussions: []
            });
        }

        const entry = booksByTitle.get(normKey);
        if (!entry.author && book.author) entry.author = book.author;
        if (book.title.includes('ё') && !entry.title.includes('ё')) entry.title = book.title.trim();
        if (book.coverUrl && (!entry.coverUrl || entry.coverUrl.startsWith('data:image/svg'))) {
            entry.coverUrl = book.coverUrl;
        }
        if (book.year) entry.years.add(book.year);

        const city = citiesById.get(club.cityId);
        if (!entry.clubs.has(club.id)) entry.clubs.set(club.id, { club, city });
        entry.discussions.push({ book, club, city });
    }

    return [...booksByTitle.values()]
        .filter(item => item.clubs.size >= 2)
        .map(item => ({
            ...item,
            clubs: [...item.clubs.values()],
            year: [...item.years].sort().join('–')
        }))
        .sort((a, b) => b.clubs.length - a.clubs.length || a.title.localeCompare(b.title, 'ru'));
}
