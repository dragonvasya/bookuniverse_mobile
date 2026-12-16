const recommendationsByClub = {
    cl20: {
        title: '«Ты, твой друг и книга» рекомендует',
        groups: [
            {
                title: 'Нон-фикшн',
                books: [
                    { title: 'Моя Лола. Записки мать-и-мачехи', author: 'Наталья Ремиш' },
                    { title: 'Наука быть живым', author: 'Джеймс Бьюдженталь' },
                    { title: 'Люся, стоп!', author: 'Людмила Гурченко' },
                    { title: 'Книга Уткина', author: 'Василий Уткин' },
                    { title: 'Собрание важных пустячков. Письма сестре и близким', author: 'Джейн Остин' },
                    { title: 'Психология любви', author: 'Александр Асмолов' },
                    { title: 'Путь к себе. Освобождение от иллюзий', author: 'Арсен Акопян' },
                    { title: 'Когда заходит солнце. Семейство Томаса Манна в Санари', author: 'Флориан Иллиес' },
                ],
            },
            {
                title: 'Современная русскоязычная проза',
                books: [
                    { title: 'С неба упали три яблока', author: 'Наринэ Абгарян' },
                    { title: 'Любимчик Эпохи', author: 'Катя Качур' },
                    { title: 'Невьянская башня', author: 'Алексей Иванов' },
                    { title: 'Жребий праведных грешниц', author: 'Наталья Нестерова' },
                    { title: 'Истории моей мамы', author: 'Маша Трауб' },
                    { title: 'Моя бабушка — Лермонтов', author: 'Маша Трауб' },
                    { title: 'Базар-вокзал', author: 'Маша Трауб' },
                    { title: 'Бабушка, которая хотела стать деревом', author: 'Маша Трауб' },
                    { title: 'Наша девочка', author: 'Маша Трауб' },
                ],
            },
            {
                title: 'Зарубежная литература',
                books: [
                    { title: 'Вторая жизнь Уве', author: 'Фредрик Бакман' },
                    { title: 'Всё красное', author: 'Иоанна Хмелевская' },
                    { title: 'Там, где раки поют', author: 'Делия Оуэнс' },
                    { title: 'Изумительный Морис и его учёные грызуны', author: 'Терри Пратчетт' },
                    { title: 'Велнесс', author: 'Нейтан Хилл' },
                ],
            },
            {
                title: 'Классика',
                books: [
                    { title: 'Сержант милиции', author: 'Иван Лазутин' },
                    { title: 'Тихий Дон', author: 'Михаил Шолохов' },
                    { title: 'Я, бабушка, Илико и Илларион', author: 'Нодар Думбадзе' },
                    { title: 'Новеллы', author: 'Стефан Цвейг' },
                    { title: 'Вечный зов', author: 'Анатолий Иванов' },
                    { title: 'Монахиня', author: 'Дени Дидро' },
                    { title: 'Каменный пояс', author: 'Евгений Фёдоров' },
                ],
            },
        ],
    },
    cl24: {
        title: 'Лама рекомендует',
        groups: [
            {
                title: 'Нон-фикшн',
                books: [
                    {
                        title: 'Списки на заметку',
                        author: 'Шон Ашер',
                        description: 'Антология любопытных списков, оставленных выдающимися людьми разных эпох: от прогнозов на будущее Роберта Хайнлайна до учета грехов от Исаака Ньютона.',
                    },
                    {
                        title: 'Гении и аутсайдеры',
                        author: 'Малкольм Гладуэлл',
                        description: 'Книга о том, чем определяется успех.',
                    },
                    {
                        title: 'Тонкое искусство пофигизма',
                        author: 'Марк Мэнсон',
                        description: 'Книга о том, как обрести внутреннюю свободу, осознанно выбирая, на что тратить внимание и силы, и принимая трудности как часть роста.',
                    },
                ],
            },
            {
                title: 'Биографии и мемуары',
                books: [
                    {
                        title: 'Сердце хирурга',
                        author: 'Фёдор Углов',
                        description: 'Книга-исповедь выдающегося советского хирурга, размышления о долге врача перед человеком и обществом.',
                    },
                    {
                        title: 'Воспоминания о Савицком',
                        author: 'Мариника Бабаназарова',
                        description: 'Мемуарные свидетельства о художнике и основателе «Лувра в пустыне» Игоре Савицком.',
                    },
                ],
            },
            {
                title: 'Художественная проза',
                books: [
                    {
                        title: 'Девочка со спичками',
                        author: 'Ганс Христиан Андерсен',
                        description: 'Пронзительный святочный рассказ о бедной девочке, пытающейся согреться в морозную ночь.',
                    },
                ],
            },
        ],
    },
};

export function buildClubRecommendations(clubId) {
    const recommendations = recommendationsByClub[clubId];
    if (!recommendations) return null;

    const panel = document.createElement('details');
    panel.className = 'club-recommendations';
    const summary = document.createElement('summary');
    summary.textContent = recommendations.title;
    panel.appendChild(summary);

    for (const group of recommendations.groups) {
        const section = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = group.title;
        const list = document.createElement('ul');

        for (const book of group.books) {
            const item = document.createElement('li');
            const title = document.createElement('strong');
            title.textContent = `«${book.title}»`;
            const author = document.createElement('span');
            author.textContent = book.author;
            item.append(title, author);
            if (book.description) {
                const description = document.createElement('p');
                description.textContent = book.description;
                item.appendChild(description);
            }
            list.appendChild(item);
        }

        section.append(heading, list);
        panel.appendChild(section);
    }

    return panel;
}
