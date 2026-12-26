import { getDB } from '@db';
import { austenTrend } from '../data/austen-trends.js';
import { escapeHtml, normalizeTitle, pluralize } from './stats.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_LABEL = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
});
const DATE_WITH_YEAR = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const LONG_DATE_LABEL = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' });
const MONTH_LABEL = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });
const DAY_FORMS = ['день', 'дня', 'дней'];
const MEETING_FORMS = ['встреча', 'встречи', 'встреч'];
const CLUB_FORMS = ['клуб', 'клуба', 'клубов'];

const TRENDS = [
    austenTrend,
    {
        title: 'К востоку от Эдема',
        author: 'Джон Стейнбек',
        readingStartIds: ['b_synchro_east_of_eden'],
        premiere: {
            date: '2026-10-01',
            label: 'Премьера сериала на Netflix',
            url: 'https://media.netflix.com/en/only-on-netflix/81611854',
        },
        drivers: [
            ['Семейные конфликты', 'Соперничество братьев и конфликты, которые повторяются из поколения в поколение, дают повод поговорить о свободе выбора.'],
        ],
    },
    {
        title: 'Анна Каренина',
        author: 'Лев Толстой',
        from: '2026-10-01',
        drivers: [
            ['Семья и общество', 'Роман даёт повод обсудить, как семейные обязанности и общественные ожидания влияют на выбор героев.'],
        ],
    },
    {
        title: 'Трудно быть богом',
        author: 'Аркадий и Борис Стругацкие',
        premiere: {
            date: '2026-09-03',
            label: 'Премьера сериала на Wink',
            url: 'https://wink.ru/blog/grafik-premery-trudno-byt-bogom-2026-kogda-vyydut-vse-serii',
        },
        additionalMeetings: [
            {
                clubName: 'Литературный клуб «БеседКа»',
                cityName: 'Йошкар-Ола',
                dateKey: '2026-10-24',
                meetingTime: '12:00',
                location: 'Национальная библиотека имени С. Г. Чавайна',
                sourceUrl: 'https://nbmariel.ru/literaturnyj-klub-besedka-bratya-strugaczkie-trudno-byt-bogom-2/',
            },
            {
                clubName: 'UNryal Readers',
                cityName: 'Москва',
                dateKey: '2026-11-25',
                sourceUrl: 'https://www.korpandco.ru/article/299802',
            },
            {
                clubName: 'Библиоклуб 217',
                cityName: 'Москва',
                dateKey: '2026-11-26',
                meetingTime: '19:00',
                location: 'Библиотека № 217, ул. Довженко, 6',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://gudeli.ru/moscow/events/trudno-byt-bogom-m-72/',
            },
            {
                clubName: 'Книжный клуб «Повелитель книг»',
                cityName: 'Уфа',
                dateKey: '2026-12-14',
                meetingTime: '19:00',
                location: '«Квартирник», ул. Пушкина, 40, 3-й этаж',
                sourceUrl: 'https://t.me/ufa_bookclub/476',
                registerUrl: 'https://t.me/pe_peppery',
            },
        ],
        drivers: [
            ['Границы вмешательства', 'Повесть ставит вопрос о том, когда наблюдатель вправе вмешаться и чем может обернуться его бездействие.'],
        ],
    },
    {
        title: 'Клара и Солнце',
        author: 'Кадзуо Исигуро',
        premiere: {
            date: '2026-10-23',
            label: 'Выход фильма в кинотеатрах США',
            url: 'https://www.sonypictures.com/movies/klaraandthesun/register',
            description: 'Экранизацию снял Тайка Вайтити.',
        },
        additionalMeetings: [
            {
                clubName: 'Литературный клуб «Ухвата»',
                cityName: 'Москва',
                dateKey: '2026-11-22',
                meetingTime: '17:00',
                location: 'Ресторан «Ухват»',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://www.restoclub.ru/msk/place/uhvat/news/pervaja-vstrecha-literaturnogo-kluba-uhvata',
            },
            {
                clubName: 'Интеллектуальный клуб «Академия»',
                cityName: 'Москва',
                dateKey: '2026-11-25',
                meetingTime: '19:00',
                location: 'Библиотека им. В. В. Вересаева',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://telemoon.app/ru/channel/booklogbook/posts',
            },
            {
                clubName: 'Книжный клуб «ДоВоД»',
                cityName: 'Самара',
                dateKey: '2026-12-13',
                meetingTime: '17:00',
                location: 'Кооператив «Бутылист», Самарская ул., 188А',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/butylist/6698',
                registerUrl: 'https://t.me/butylist',
            },
        ],
        drivers: [
            ['Привязанность к искусственному другу', 'История Клары даёт повод обсудить, как забота и дружба меняются, когда собеседник — машина.'],
        ],
    },
    {
        title: 'Тайный дневник Верити',
        author: 'Колин Гувер',
        premiere: {
            date: '2026-10-02',
            label: 'Выход фильма в кинотеатрах США',
            url: 'https://www.aboutamazon.com/news/entertainment/amazon-mgm-studios-films',
        },
        additionalMeetings: [
            {
                clubName: 'Волгоградский книжный клуб',
                cityName: 'Волгоград',
                dateKey: '2026-10-12',
                sourceUrl: 'https://telemetr.io/ru/channels/1877135648-bookclubvlg/posts',
            },
            {
                clubName: 'Книжный клуб «ДоВоД»',
                dateKey: '2026-10-18',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://search-t.me/channel/bookclubdovod',
            },
            {
                clubName: 'Книжный клуб «Прочтение»',
                cityName: 'Санкт-Петербург',
                dateKey: '2026-10-29',
                location: 'Ресторан Michèle, Малая Морская ул., 24',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://telemetr.me/content/club_prochtenie',
            },
            {
                clubName: 'Книжный клуб «Многоточие»',
                cityName: 'Санкт-Петербург',
                dateKey: '2026-11-15',
                meetingTime: '12:00',
                location: '«Точка Импро», Большая Посадская ул., 24/2',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://clubber.ru/poster/main.php?id=69397',
            },
        ],
        drivers: [
            ['Противоречивые версии событий', 'Дневник и письмо предлагают разные объяснения произошедшего. За обсуждением можно сопоставить улики и решить, кому верить.'],
        ],
    },
    {
        title: 'Проект «Аве Мария»',
        author: 'Энди Вейер',
        premiere: {
            date: '2026-03-20',
            label: 'Выход фильма в кинотеатрах США',
            url: 'https://www.aboutamazon.com/news/entertainment/project-hail-mary-early-movie-tickets-prime-members',
            description: 'В широкий прокат вышла экранизация «Проект „Конец света“» с Райаном Гослингом.',
        },
        additionalMeetings: [
            {
                clubName: 'Онлайн-клуб «Мысли через текст»',
                cityName: 'Онлайн',
                dateKey: '2026-03-29',
                pastStatus: 'Обсуждение на LiveLib',
                sourceUrl: 'https://www.livelib.ru/group/1990/post/198424-obsuzhdaem-proekt-ave-mariya-onlajn-knizhnyj-klub-v-marte-2026',
            },
            {
                clubName: 'Книжный клуб «Нам по пути»',
                cityName: 'Онлайн',
                dateKey: '2026-06-13',
                meetingTime: '12:00',
                sourceUrl: 'https://t.me/nampoputipodcast/588',
            },
            {
                clubName: 'Книжный клуб The Station',
                cityName: 'Онлайн',
                dateKey: '2026-07-12',
                pastStatus: 'Клубный эфир',
                sourceUrl: 'https://www.youtube.com/watch?v=_NxovATze8I',
            },
            {
                clubName: 'Книжный клуб пространства «Соты»',
                cityName: 'Новое Девяткино',
                dateKey: '2026-09-19',
                meetingTime: '14:00',
                location: 'СКК «Рондо», Школьная ул., 6',
                sourceUrl: 'https://www.ecoruspace.me/?action=view&id_news=173703463',
            },
            {
                clubName: 'Книжный клуб Views.Books',
                cityName: 'Онлайн',
                dateKey: '2026-11-08',
                meetingTime: '12:00',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://www.ecoruspace.me/?action=view&id_news=156906432',
            },
        ],
        summaryNote: 'Для встречи Views.Books известен анонс. Клуб «Читаем по любви» включил книгу в программу 1–30 декабря без отдельной даты обсуждения.',
        drivers: [
            ['Выход фильма на Prime Video', 'С 3 июля 2026 года экранизация стала доступна на платформе.'],
            ['Наука и первый контакт', 'История Райланда Грейса и Рокки даёт повод обсудить, как герои находят общий язык и решают научные задачи вместе.'],
        ],
    },
    {
        title: '1984',
        author: 'Джордж Оруэлл',
        from: '2026-01-01',
        coverUrl: '/cover-orwell-1984.jpg',
        additionalMeetings: [
            {
                clubName: 'Деловой ЛитКлуб',
                cityName: 'Онлайн',
                dateKey: '2026-03-26',
                meetingTime: '19:00 МСК',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/litclub/701',
            },
            {
                clubName: 'Книжный клуб Inhound',
                cityName: 'Онлайн',
                dateKey: '2026-04-04',
                pastStatus: 'Первая встреча цикла',
                sourceUrl: 'https://inhound.club/1984',
            },
            {
                clubName: 'Книжный клуб Научной библиотеки НГУЭУ',
                cityName: 'Новосибирск',
                dateKey: '2026-04-28',
                meetingTime: '15:05',
                location: 'Научная библиотека НГУЭУ, ауд. 3-110',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://public.nsuem.ru/employee/events/147495/',
            },
            {
                clubName: 'Женский книжный клуб Екатеринбурга',
                cityName: 'Екатеринбург',
                dateKey: '2026-06-27',
                meetingTime: '12:00',
                location: 'Библиотека № 26, ул. Белинского, 163Б',
                sourceUrl: 'https://t.me/wbcekb/110',
            },
            {
                clubName: 'Книжный клуб «Не осудим, но обсудим!»',
                cityName: 'Алматы',
                dateKey: '2026-08-15',
                meetingTime: '13:00',
                sourceUrl: 'https://t.me/neosudimnoobsudimkk/200',
            },
            {
                clubName: 'Книжный клуб «Классика. Перезагрузка»',
                cityName: 'Ярославль',
                dateKey: '2026-11-01',
                meetingTime: '16:00',
                location: 'Центр библиотечного обслуживания молодежи, Московский проспект, 147',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://tryvibe.online/events/185006',
            },
        ],
        drivers: [
            ['Язык и власть', 'Новояз и переписывание прошлого дают повод обсудить, как язык влияет на способность спорить с официальной версией событий.'],
            ['Наблюдение и личная свобода', 'История Уинстона и Джулии помогает поставить вопрос о том, как постоянное наблюдение меняет поведение и доверие между людьми.'],
        ],
    },
    {
        title: 'Грозовой перевал',
        author: 'Эмили Бронте',
        coverUrl: '/cover-wuthering-heights.jpg',
        premiere: {
            date: '2026-02-13',
            label: 'Выход фильма в кинотеатрах США и Великобритании',
            url: 'https://www.wutheringheightsfilm.com/synopsis/',
            description: 'Экранизацию сняла Эмиральд Феннелл, главные роли сыграли Марго Робби и Джейкоб Элорди. Международный прокат начался 11 февраля.',
        },
        additionalMeetings: [
            {
                clubName: 'Книжный клуб Inhound',
                cityName: 'Онлайн',
                dateKey: '2026-02-14',
                pastStatus: 'Начало совместного чтения',
                sourceUrl: 'https://t.me/inhound/1255',
            },
            {
                clubName: 'Книжный клуб «Книжная Ельцовка»',
                cityName: 'Новосибирск',
                dateKey: '2026-02-18',
                location: 'Библиотека им. С. Т. Аксакова',
                sourceUrl: 'https://cbslomonosova.ru/index.php?start=564',
            },
            {
                clubName: 'Книжный клуб «Читать(не)вредно»',
                cityName: 'Минск',
                dateKey: '2026-02-25',
                meetingTime: '18:00',
                location: 'Коворкинг Научной библиотеки БНТУ',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/nbbntu/2445',
            },
            {
                clubName: 'Благотворительный книжный клуб «Это я тоже читала»',
                cityName: 'Онлайн',
                dateKey: '2026-03-15',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/eto_ya_chitala/13',
            },
            {
                clubName: 'Книжный клуб ИТМО',
                cityName: 'Санкт-Петербург',
                dateKey: '2026-03-18',
                meetingTime: '19:00',
                location: 'Библиотека ИТМО, ул. Ломоносова, 9',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/ITMO_Library/2408',
            },
            {
                clubName: 'Бук Клаб в Москве',
                cityName: 'Москва',
                dateKey: '2026-03-25',
                meetingTime: '19:30',
                location: 'Кафе «Алёнка», м. Маяковская',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/bookclub_msc/461',
            },
            {
                clubName: 'Литературный клуб «Читалка»',
                cityName: 'Санкт-Петербург',
                dateKey: '2026-03-29',
                meetingTime: '12:00',
                location: 'Библиотека «СФЕРА», ул. Лагоды, 7, стр. 1',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/sferalib/480',
            },
            {
                clubName: 'Казанский книжный клуб',
                cityName: 'Казань',
                dateKey: '2026-04-05',
                location: 'Паб «Тринити»',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/Kazanbookclub/192',
            },
            {
                clubName: 'Книжный клуб «Без спойлеров»',
                cityName: 'Нижний Новгород',
                dateKey: '2026-04-29',
                meetingTime: '17:00',
                location: 'Библиотечно-досуговый центр, пр. Молодёжный, 44Б',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://lib-avt.ru/news/den-otca?page=12',
            },
            {
                clubName: 'Книжный клуб BLAR',
                cityName: 'Москва',
                dateKey: '2026-05-16',
                meetingTime: '13:00',
                location: 'Пространство BLAR, ул. Усачёва, 13',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://blar.timepad.ru/event/3872197/',
            },
            {
                clubName: 'Книжный клуб «Литература не на лето»',
                cityName: 'Рязань',
                dateKey: '2026-06-23',
                meetingTime: '18:30',
                location: 'YourSpace, ул. Соборная, 52',
                sourceUrl: 'https://t.me/literaturanenaleto/1159',
            },
            {
                clubName: 'Женский книжный клуб Екатеринбурга',
                cityName: 'Екатеринбург',
                dateKey: '2026-09-26',
                meetingTime: '12:00',
                location: 'Библиотека № 26, ул. Белинского, 163Б',
                sourceUrl: 'https://t.me/wbcekb/160',
            },
            {
                clubName: 'Литературный клуб «Книжный МИКС»',
                cityName: 'Санкт-Петербург',
                dateKey: '2026-10-14',
                meetingTime: '16:00',
                location: 'Библиотека им. Д. С. Лихачёва, пр. Тореза, 32',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://cbsvib.ru/events/emili-bronte-grozovoj-pereval',
            },
            {
                clubName: 'Книжный клуб «Искусство диалога»',
                cityName: 'Москва',
                dateKey: '2026-10-20',
                location: 'Викторианский бар',
                sourceUrl: 'https://dialogclub24.ru/meetings',
            },
            {
                clubName: 'Женский книжный клуб Доброграда',
                cityName: 'Доброград',
                dateKey: '2026-10-31',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/dobrograd_daily/11504',
            },
            {
                clubName: 'Книжный клуб «Давайте перейдём»',
                cityName: 'Красноярск',
                dateKey: '2026-11-22',
                meetingTime: '15:00',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://t.me/davaite_pereidem/4251',
            },
            {
                clubName: 'Литературно-психологический клуб в «Новом Акрополе»',
                cityName: 'Волгоград',
                dateKey: '2026-11-22',
                meetingTime: '13:00',
                location: 'Пространство «Новый Акрополь», ул. Порт-Саида, 8А',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://morepost.ru/volgograd/event/knizhnye-posidelki-grozovoi-pereval-158320',
            },
            {
                clubName: 'Книжный клуб «Почитаем»',
                cityName: 'Казань',
                dateKey: '2026-12-07',
                meetingTime: '18:00',
                location: 'КЛАРА 11, Библиотека № 26, ул. Клары Цеткин, 11',
                pastStatus: 'Была в афише',
                sourceUrl: 'https://www.pixnoy.com/post/6713562353156210371624/',
            },
        ],
        summaryNote: 'В выборке датированных анонсов и отчётов 10 клубов присоединились с 14 февраля по 16 мая, ещё 7 — с 26 сентября по 7 декабря. Повторные группы одного клуба учитываются один раз. Интерес возник ещё до премьеры: обсуждения проходили уже в январе. За 2026 год «Читай-город — Буквоед» сообщил о продаже 29 тыс. экземпляров романа и росте продаж в 3,5 раза.',
        drivers: [
            ['Выход фильма на HBO Max', 'С 1 мая 2026 года экранизация стала доступна на стриминговой платформе.'],
            ['Новые издания романа', 'В марте «Азбука» представила новое оформление романа в связи с выходом фильма.'],
            ['Любовь, одержимость и месть', 'Отношения Хитклифа и Кэтрин, семейные конфликты и социальное неравенство дают повод обсуждать границы страсти, насилие и последствия разрушительных привязанностей.'],
            ['Споры об экранизации', 'Свободная интерпретация режиссёра усилила интерес к первоисточнику и сравнению его сюжета, героев и тем с фильмом.'],
        ],
    },
];

function getTrendEvents(db, trend) {
    const titles = new Set([trend.title, ...(trend.aliases || [])].map(normalizeTitle));
    const from = trend.premiere?.date ?? trend.from;
    const clubIdsByName = new Map(db.clubs.map(club => [normalizeTitle(club.name), club.id]));
    const catalogMeetings = db.books
        .filter(book => !book.statsOnly && !book.eventOnly && titles.has(normalizeTitle(book.title)))
        .filter(book => !trend.authorNames || trend.authorNames.includes(normalizeTitle(book.author)))
        .map(book => {
            const club = db.clubs.find(item => item.id === book.clubId);
            const city = db.cities.find(item => item.id === club?.cityId);
            return {
                book,
                clubId: club?.id,
                clubName: club?.name,
                cityName: city?.name,
                dateKey: book.meetingDate?.split(' ')[0],
                meetingTime: book.meetingTime,
                location: book.location,
                registerUrl: book.registerUrl,
            };
        })
        .filter(meeting => !trend.cities || trend.cities.has(meeting.cityName));

    const meetings = [...catalogMeetings];
    for (const meeting of trend.additionalMeetings || []) {
        if (trend.cities && !trend.cities.has(meeting.cityName)) continue;
        const match = meetings.find(({ clubName, dateKey, cityName }) =>
            dateKey === meeting.dateKey && (!trend.cities || cityName === meeting.cityName) &&
            normalizeTitle(clubName) === normalizeTitle(meeting.clubName));
        if (!match) meetings.push(meeting);
        else if (trend.cities && match.book) {
            match.sourceUrl ??= meeting.sourceUrl;
            match.pastStatus ??= meeting.pastStatus;
        }
    }

    return meetings
        .map(meeting => {
            const name = normalizeTitle(meeting.clubName);
            return {
                ...meeting,
                clubKey: trend.cities ? `${meeting.cityName}:${name}` : meeting.clubId ?? clubIdsByName.get(name) ?? name,
                date: Date.parse(`${meeting.dateKey}T00:00:00Z`),
            };
        })
        .filter(({ clubName, dateKey, date }) => clubName && Number.isFinite(date) && dateKey >= from)
        .sort((a, b) => a.date - b.date);
}

function formatTrendPeriod(start, end) {
    const first = new Date(start);
    const last = new Date(end);
    const firstMonth = MONTH_LABEL.format(first);
    const lastMonth = MONTH_LABEL.format(last);
    const firstYear = first.getUTCFullYear();
    const lastYear = last.getUTCFullYear();
    if (firstYear !== lastYear) return `${firstMonth} ${firstYear} — ${lastMonth} ${lastYear}`;
    if (firstMonth !== lastMonth) return `${firstMonth} — ${lastMonth} ${lastYear}`;
    return `${lastMonth} ${lastYear}`;
}

function renderGrowthChart(trend, meetings, today) {
    const premiere = trend.premiere;
    const originDate = premiere?.date ?? meetings[0]?.dateKey;
    if (!originDate) return '';

    const start = Date.parse(`${originDate}T00:00:00Z`);
    const end = Math.max(start + DAY_MS, meetings.at(-1)?.date ?? start);
    const seenClubs = new Set();
    const points = [];
    for (const { clubKey, clubName, date } of meetings) {
        if (seenClubs.has(clubKey)) continue;
        seenClubs.add(clubKey);
        points.push({ clubName, date, count: seenClubs.size });
    }
    const past = points.filter(point => point.date < today);
    const planned = points.slice(past.length);
    const split = planned.length ? Math.min(end, Math.max(start, today)) : end;
    const left = 26;
    const right = 306;
    const baseline = 108;
    const tick = Math.max(1, Math.ceil(points.length / 4));
    const steps = Math.max(1, Math.ceil(points.length / tick));
    const x = date => (left + (date - start) * (right - left) / (end - start)).toFixed(2);
    const y = count => (baseline - count * 92 / (steps * tick)).toFixed(2);
    const stepPath = (segment, from, initial, to) => `M${x(from)} ${y(initial)}${segment.map(({ date, count }) =>
        `H${x(date)}V${y(count)}`).join('')}H${x(to)}`;

    const grid = Array.from({ length: steps + 1 }, (_, i) => {
        const count = i * tick;
        return `<line class="m-trend-gridline" x1="${left}" x2="${right}" y1="${y(count)}" y2="${y(count)}"/>
            <text x="${left - 9}" y="${y(count)}" dy=".35em" text-anchor="end">${count}</text>`;
    }).join('');
    const markers = points.map(({ date, count, clubName }) => `<circle class="m-trend-point${date >= today ? ' is-planned' : ''}" cx="${x(date)}" cy="${y(count)}" r="3.5">
        <title>${DATE_LABEL.format(date)} · ${escapeHtml(clubName)} · ${count} ${pluralize(count, CLUB_FORMS)}</title>
    </circle>`).join('');
    const originLabel = premiere?.label ?? 'Первое обсуждение';
    const originText = premiere
        ? `<a href="${escapeHtml(premiere.url)}" target="_blank" rel="noopener noreferrer">${originLabel}</a>`
        : originLabel;
    const clubCount = `${past.length} ${pluralize(past.length, CLUB_FORMS)}`;
    const plannedCount = planned.length ? `Ещё ${planned.length} ${pluralize(planned.length, CLUB_FORMS)} в афише` : '';
    const chartLabel = `${originLabel} ${DATE_LABEL.format(start).replace(/\.$/, '')}. Прошедшие встречи — ${clubCount}.${plannedCount ? ` ${plannedCount}.` : ''}`;
    const endDate = meetings.at(-1)?.date;

    return `<figure class="m-trend-growth">
        <figcaption>
            <div class="m-trend-growth-heading">
                <h4>Как росло число клубов</h4>
                <strong>${clubCount}</strong>
            </div>
            <p class="m-trend-origin"><time datetime="${originDate}">${DATE_LABEL.format(start)}</time> · ${originText}</p>
        </figcaption>
        <svg viewBox="0 0 320 136" role="img" aria-label="${escapeHtml(chartLabel)}">
            ${grid}
            <line class="m-trend-trigger" x1="${left}" x2="${left}" y1="8" y2="${baseline}"/>
            <path class="m-trend-step" d="${stepPath(past, start, 0, split)}"/>
            ${planned.length ? `<path class="m-trend-step is-planned" d="${stepPath(planned, split, past.length, end)}"/>` : ''}
            ${markers}
            <text class="m-trend-trigger-date" x="${left}" y="128">${DATE_LABEL.format(start)}</text>
            ${endDate > start ? `<text x="${right}" y="128" text-anchor="end">${DATE_LABEL.format(endDate)}</text>` : ''}
        </svg>
        ${plannedCount ? `<p class="m-trend-planned">${plannedCount}</p>` : ''}
    </figure>`;
}

function renderDrivers({ premiere, drivers }) {
    const premiereDriver = premiere ? `<div>
        <dt>${escapeHtml(premiere.label)}</dt>
        <dd><time datetime="${escapeHtml(premiere.date)}">${LONG_DATE_LABEL.format(new Date(premiere.date))}</time>${premiere.description ? ` ${escapeHtml(premiere.description)}` : ''}</dd>
    </div>` : '';
    const topics = drivers.map(([label, description]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(description)}</dd></div>`).join('');

    return `<section class="m-trend-context">
        <h4>Драйверы</h4>
        <dl>${premiereDriver}${topics}</dl>
    </section>`;
}

function renderMeetingRows(meetings, today, dateLabel = DATE_LABEL) {
    return meetings.map(({ novelTitle, clubName, cityName, date, dateKey, meetingTime, location, pastStatus, sourceUrl, registerUrl }) => {
        const upcoming = date >= today;
        const status = novelTitle && date === today ? 'Сегодня' : upcoming ? 'Предстоит' : pastStatus || 'Прошла';
        const links = [
            sourceUrl && `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Источник</a>`,
            upcoming && registerUrl && `<a href="${escapeHtml(registerUrl)}" target="_blank" rel="noopener noreferrer">Записаться</a>`,
        ].filter(Boolean).join('');
        return `<li class="m-trend-meeting${upcoming ? ' is-upcoming' : ''}">
            <strong>${escapeHtml(clubName)}</strong>
            ${novelTitle ? `<span class="m-trend-novel">«${escapeHtml(novelTitle)}»</span>` : ''}
            <div class="m-trend-meeting-meta">
                <time datetime="${dateKey}">${dateLabel.format(date)}</time>
                <span class="m-trend-status">${escapeHtml(status)}</span>
            </div>
            <span>${[cityName, meetingTime].filter(Boolean).map(escapeHtml).join(' · ')}</span>
            ${location ? `<span>${escapeHtml(location)}</span>` : ''}
            ${links ? `<div class="m-trend-meeting-links">${links}</div>` : ''}
        </li>`;
    }).join('');
}

function renderAuthorTrend(db, trend, today, trendingBooks) {
    const authorNames = trend.authorNames.map(normalizeTitle);
    const meetings = trend.novels.flatMap(novel => getTrendEvents(db, {
        ...novel, from: trend.from, cities: trend.cities, authorNames,
    }).map(meeting => ({ ...meeting, novelTitle: novel.title }))).sort((a, b) => a.date - b.date);

    // Compare equal intervals from the film release. The last one starts on the series release.
    const start = Date.parse(trend.releases[0].date);
    const end = Date.parse(trend.through) + DAY_MS;
    const period = trend.periodDays * DAY_MS;
    const yearToDate = meetings.filter(m => m.date < end);
    const earlier = yearToDate.filter(m => m.date < start);
    const current = yearToDate.filter(m => m.date >= start);
    const later = meetings.filter(m => m.date >= end);
    const clubs = list => new Set(list.map(m => m.clubKey)).size;
    const periods = [];
    for (let first = start; first + period <= end; first += period) {
        const count = clubs(current.filter(m => m.date >= first && m.date < first + period));
        periods.push({ first, last: first + period - DAY_MS, count });
    }
    if (periods.length < 2 || periods.some(({ count }, i) => i > 0 && count <= periods[i - 1].count)) return '';

    for (const { book } of yearToDate) {
        if (book) trendingBooks.add(book);
    }
    const novels = trend.novels.filter(novel => yearToDate.some(m => m.novelTitle === novel.title));
    const bookRows = novels.map(({ title, coverUrl }) => {
        const matches = m => m.novelTitle === title;
        const cover = coverUrl || meetings.find(m => matches(m) && m.book?.coverUrl)?.book.coverUrl;
        return `<tr>
            <th scope="row"><div class="m-trend-title-cell">
                ${cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
                <span>${escapeHtml(title)}</span>
            </div></th>
            <td>${clubs(yearToDate.filter(matches))}</td>
            <td>${clubs(current.filter(matches))}</td>
        </tr>`;
    }).join('');
    const startLabel = DATE_LABEL.format(start);
    const bars = periods.map(({ first, last, count }) => `<div class="m-trend-compare-row">
        <span>${DATE_LABEL.format(first)} — ${DATE_LABEL.format(last)}</span>
        <div><i style="width: ${100 * count / periods.at(-1).count}%"></i></div><strong>${count}</strong>
    </div>`).join('');
    const releases = trend.releases.map(({ date, label, url }) => `<p class="m-trend-origin">
        <time datetime="${date}">${DATE_LABEL.format(Date.parse(date))}</time>
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>
    </p>`).join('');
    const calendar = (label, list) => list.length ? `<details class="m-trend-clubs">
        <summary>${label} · ${list.length} ${pluralize(list.length, MEETING_FORMS)} <i class="ph ph-caret-down" aria-hidden="true"></i></summary>
        <ol class="m-trend-timeline" aria-label="${label}">${renderMeetingRows(list, today, DATE_WITH_YEAR)}</ol>
    </details>` : '';

    return `<article class="m-trend-book m-author-trend">
        <header>
            <div class="m-trend-growth-heading">
                <h3>${escapeHtml(trend.author)}</h3>
                <span class="m-trend-badge is-rising">Восходящий тренд</span>
            </div>
            <p class="m-trend-author">Россия · ${startLabel} — ${DATE_WITH_YEAR.format(end - DAY_MS)}</p>
        </header>
        <section class="m-trend-growth">
            <h4>Число клубов за каждые ${trend.periodDays} ${pluralize(trend.periodDays, DAY_FORMS)}</h4>
            <p class="m-trend-period">По датам встреч в афишах и отчётах</p>
            ${bars}
        </section>
        <table class="m-trend-novels" aria-label="Сколько клубов выбрали каждый роман к ${DATE_WITH_YEAR.format(end - DAY_MS)}">
            <thead><tr><th scope="col">Роман</th><th scope="col">С 1 янв.</th><th scope="col">С ${startLabel}</th></tr></thead>
            <tbody>${bookRows}</tbody>
        </table>
        <section class="m-trend-context">
            <h4>Что могло повлиять на выбор клубов</h4>
            ${releases}
        </section>
        <p class="m-trend-summary">${escapeHtml(trend.note)}</p>
        ${calendar(`С ${startLabel} по ${DATE_LABEL.format(end - DAY_MS)}`, current)}
        ${calendar(`До ${startLabel}`, earlier)}
        ${calendar('Дальше в афише', later)}
    </article>`;
}

function renderTrend(trend, events, today, fallbackCover) {
    const isReadingStart = ({ book }) => trend.readingStartIds?.includes(book?.id);
    const meetings = events.filter(event => !isReadingStart(event));
    const upcomingReadings = events.filter(event => event.date >= today && isReadingStart(event));
    const from = trend.premiere?.date ?? trend.from;
    const period = formatTrendPeriod(meetings[0]?.dateKey ?? from, meetings.at(-1)?.dateKey ?? from);
    const cover = meetings.find(({ book }) => book?.coverUrl && !book.coverUrl.startsWith('data:'))?.book.coverUrl ?? fallbackCover;
    const title = escapeHtml(trend.title);
    const hasUpcomingMeetings = meetings.at(-1)?.date >= today;
    const isRising = hasUpcomingMeetings || upcomingReadings.length > 0;
    const status = isRising ? 'Восходящий тренд' : 'Прошедший тренд';
    const meetingUnit = pluralize(meetings.length, MEETING_FORMS);
    const gaps = meetings.slice(1).map((meeting, index) => {
        const previous = meetings[index];
        const days = (meeting.date - previous.date) / DAY_MS;
        const dates = `${DATE_LABEL.format(previous.date)} → ${DATE_LABEL.format(meeting.date)}`;
        return { days, dates };
    });
    let summary = meetings.length ? `${meetings.length} ${meetingUnit}` : 'В этом периоде пока нет встреч.';
    if (gaps.length) {
        const span = (meetings.at(-1).date - meetings[0].date) / DAY_MS;
        const days = gaps.map(gap => gap.days);
        const shortest = Math.min(...days);
        const longest = Math.max(...days);
        summary += ` за ${span} ${pluralize(span, DAY_FORMS)}`;
        if (shortest !== longest) {
            const longestUnit = pluralize(longest, ['дня', 'дней', 'дней']);
            const intervalIntro = hasUpcomingMeetings ? 'Между встречами по календарю' : 'Между встречами прошло';
            summary += `. ${intervalIntro} от ${shortest} до ${longest} ${longestUnit}.`;
        }
    }

    const intervals = gaps.map(({ days, dates }) => {
        const label = `${dates}, ${days} ${pluralize(days, DAY_FORMS)}`;
        return `<li class="m-trend-gap" style="--days: ${Math.max(1, days)}" aria-label="${label}" title="${label}">${days}</li>`;
    }).join('');

    const rows = renderMeetingRows(meetings, today);

    const readingRows = upcomingReadings.map(({ clubName, date, dateKey, registerUrl }) => `
        <li class="m-trend-meeting">
            <strong>${escapeHtml(clubName)}</strong>
            <time datetime="${dateKey}">${LONG_DATE_LABEL.format(date)}</time>
            ${registerUrl ? `<div class="m-trend-meeting-links"><a href="${escapeHtml(registerUrl)}" target="_blank" rel="noopener noreferrer">Вступить в клуб</a></div>` : ''}
        </li>`).join('');

    return `
        <article class="m-trend-book">
            <header class="m-trend-heading">
                <div class="m-trend-art">
                    <i class="ph ph-book" aria-hidden="true"></i>
                    ${cover ? `<img class="m-trend-cover" src="${escapeHtml(cover)}" alt="Обложка книги «${title}»" referrerpolicy="no-referrer">` : ''}
                </div>
                <div>
                    <h3>${title}</h3>
                    <p class="m-trend-author">${escapeHtml(trend.author)}</p>
                    <p class="m-trend-period">${period}</p>
                    <strong class="m-trend-badge${isRising ? ' is-rising' : ''}">${status}</strong>
                </div>
            </header>
            ${renderGrowthChart(trend, meetings, today)}
            ${readingRows ? `<section class="m-trend-readings">
                <h4>Предстоящее чтение</h4>
                <ul class="m-trend-timeline">${readingRows}</ul>
            </section>` : ''}
            <p class="m-trend-summary">${summary}</p>
            ${trend.summaryNote ? `<p class="m-trend-summary">${escapeHtml(trend.summaryNote)}</p>` : ''}
            ${rows ? `<details class="m-trend-clubs">
                <summary>Клубы и даты <i class="ph ph-caret-down" aria-hidden="true"></i></summary>
                <ol class="m-trend-timeline" aria-label="Календарь обсуждений">${rows}</ol>
            </details>` : ''}
            ${intervals ? `<section class="m-trend-intervals">
                <h4>Дни между встречами</h4>
                <ol class="m-trend-gap-bar">${intervals}</ol>
            </section>` : ''}
            ${renderDrivers(trend)}
        </article>`;
}

export function initTrends() {
    const trendingBooks = new Set();
    const container = document.getElementById('trends-content');
    if (!container) return trendingBooks;
    const db = getDB();
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    container.innerHTML = TRENDS.map(trend => {
        if (trend.novels) return renderAuthorTrend(db, trend, today, trendingBooks);
        const events = getTrendEvents(db, trend);
        for (const { book } of events) {
            if (book) trendingBooks.add(book);
        }
        const titleKey = normalizeTitle(trend.title);
        const fallbackCover = db.books.find(book => normalizeTitle(book.title) === titleKey &&
            book.coverUrl && !book.coverUrl.startsWith('data:'))?.coverUrl ?? trend.coverUrl;
        return renderTrend(trend, events, today, fallbackCover);
    }).join('');
    container.querySelectorAll('.m-trend-cover').forEach(image => {
        image.addEventListener('error', () => image.remove(), { once: true });
    });
    return trendingBooks;
}
