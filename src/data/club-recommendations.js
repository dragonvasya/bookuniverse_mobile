const recommendationsByClub = {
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
            const description = document.createElement('p');
            description.textContent = book.description;
            item.append(title, author, description);
            list.appendChild(item);
        }

        section.append(heading, list);
        panel.appendChild(section);
    }

    return panel;
}
