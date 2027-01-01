import { meanings } from './tag-context.js';
const THEME_MATRIX = {
    'Смысл жизни': { 'экзистенциальный поиск': 1, предназначение: .9, смерть: .8, одиночество: .7, выбор: .7, кризис: .7, 'духовный путь': .6, счастье: .4 },
    'Самореализация': { 'профессиональный опыт': .8, призвание: 1, амбиции: .9, признание: .8, независимость: .7, мастерство: .7, труд: .6 },
    'Любовь': { 'романтические отношения': 1, привязанность: .8, близость: .8, ревность: .6, страсть: .7, утрата: .5, верность: .6 },
    'Отношения': { близость: .9, конфликт: .8, коммуникация: .8, доверие: .8, принятие: .6, зависимость: .5, прощение: .5 },
    'Дружба': { верность: 1, товарищество: 1, взаимопомощь: .8, доверие: .7, жертвенность: .6, утрата: .4 },
    'Семья': { память: .8, традиции: .7, родители: 1, дети: 1, поколения: .9, наследие: .8, 'семейная травма': .7, дом: .7, род: .8 },
    'Власть': { 'вымышленная война': .8, власть: 1, контроль: 1, государство: .9, элиты: .8, манипуляция: .8, политика: .8, насилие: .6, революция: .5 },
    'Свобода': { независимость: 1, выбор: .9, сопротивление: .8, индивидуализм: .8, бунт: .7, самовыражение: .7 },
    'Вера': { традиции: .7, бог: 1, религия: 1, духовность: .8, сомнение: .7, искупление: .7, грех: .7, надежда: .5 },
    'Мораль': { 'добро и зло': 1, ответственность: .9, совесть: .8, справедливость: .8, долг: .7, искупление: .6 },
    'Общество': { традиции: .7, поколения: .6, 'социальное устройство': 1, неравенство: .8, классы: .8, культура: .8, нормы: .7, коллектив: .7, институты: .8 },
    'История': { история: 1, цивилизации: 1, эпоха: 1, война: .8, революция: .8, память: .8, традиции: .7, наследие: .7, поколения: .6, риск: .6,
        'развитие обществ': 1, 'столкновение культур': .9, 'история человечества': .8, империи: .7 },
    'Будущее': { 'космические цивилизации': .8, 'долгосрочное будущее': .7, прогноз: 1, 'технологический прогресс': .8, 'трансформация общества': .8, космос: .6 },
    'Наука': { 'научный метод': 1, открытие: .9, эксперимент: .8, космос: .5 },
    'Творчество': {
        дизайн: 1, 'визуальная коммуникация': 1, 'информационный дизайн': 1, 'графический дизайн': 1,
        'промышленный дизайн': 1, 'проектирование интерфейсов': 1, архитектура: .9, эстетика: .9,
        типографика: .9, 'пользовательский опыт': .8, 'визуализация данных': .8, реклама: .6,
        творчество: 1, искусство: 1, самовыражение: .8, талант: .8, вдохновение: .8, создание: .7, мастерство: .6 },
    'Лидерство': { лидерство: 1, влияние: 1, ответственность: .8, рациональность: .7, стратегия: .8, 'принятие решений': .8, харизма: .6 },
    'Психология': { 'пользовательский опыт': .6, память: .8, психология: 1, взросление: 1, эксперимент: .8, рациональность: .8,
        инициация: 1, 'поиск себя': .9, ошибки: .7, опыт: .8, самостоятельность: .8, кризис: .6,
        личность: 1, травма: .8, эмоции: .8, бессознательное: .8, мотивация: .8, самоанализ: .8 },
    'Достижения': { успех: 1, результат: .9, эффективность: .8, карьера: .8, продуктивность: .7, амбиции: .7 },
    'Приключения': { 'космические цивилизации': .6, приключения: 1, путешествие: .9, экспедиция: .9, риск: .6 },
    'Технологии': { 'проектирование интерфейсов': .7, ии: 1, программирование: 1, алгоритмы: 1, 'математика вычислений': 1, робототехника: 1, технология: .8 },
    'Бизнес': { реклама: .8, риск: .6, предпринимательство: 1, экономика: 1, финансы: 1, инвестиции: .9, 'управление продуктом': 1, бизнес: .9 },
    'Образование': { образование: 1, педагогика: 1, преподавание: 1, 'онлайн-обучение': .9 },
};

const COLORS = [
    '#e1a4ff', '#f4cd85', '#ff9ba8', '#ffb9a4', '#f8da93', '#ffcfac', '#9caaff', '#93d4ff', '#d6b9ff', '#dbaef1',
    '#8fcaff', '#deb48f', '#86e5d0', '#a3edf1', '#b8adff', '#f3b382', '#b7bfff', '#f2d975', '#94d6b3',
    '#58caff', '#f3b86e', '#d2a5ff',
];

export const THEMES = Object.fromEntries(Object.keys(THEME_MATRIX).map((name, index) => [name, { name, color: COLORS[index] }]));
export const TAG_TO_THEMES = new Map();
for (const [theme, tags] of Object.entries(THEME_MATRIX)) {
    for (const [tag, weight] of Object.entries({ [theme.toLowerCase()]: 1, ...tags })) {
        if (!TAG_TO_THEMES.has(tag)) TAG_TO_THEMES.set(tag, {});
        TAG_TO_THEMES.get(tag)[theme] = weight;
    }
}
for (const [specific, topic, base, source] of meanings) {
    TAG_TO_THEMES.set(specific, { [topic]: TAG_TO_THEMES.get(base)[source] });
}
export const TAG_NAMES = [...TAG_TO_THEMES.keys()].sort((a, b) => a.localeCompare(b, 'ru'));
export const tagLabel = tag => ({ бог: 'Бог', ии: 'ИИ' })[tag] ?? tag;

const aliases = new Map([
    ['история и цивилизации', 'история'], ['психология и взросление', 'психология'],
    ['творчество и дизайн', 'творчество'], ['бизнес и экономика', 'бизнес'], ['ии и технологии', 'технологии'],
    ['потеря', 'утрата'], ['поколение', 'поколения'],
]);

export function cleanTags(tags) {
    if (!tags || typeof tags !== 'object') return {};
    const result = {};
    for (const [raw, weight] of Object.entries(tags)) {
        const tag = aliases.get(raw) ?? raw;
        if (!TAG_TO_THEMES.has(tag) || !Number.isInteger(weight) || weight < 1 || weight > 5) continue;
        result[tag] = Math.max(result[tag] ?? 0, weight);
    }
    return result;
}

// Interpret ambiguous tags in the context of the whole book.
function contextualTag(tag, tags) {
    if (tag === 'принятие' && (tags['поиск себя'] || tags.самоанализ) && !tags.дети && !tags.доверие) return 'принятие себя';
    if (tag === 'доверие' && tags.институты && !tags.дети && !tags.товарищество) return 'доверие к институтам';
    if (tag === 'доверие' && (tags.бизнес || tags.финансы) && !tags.товарищество) return 'деловое доверие';
    if (tag === 'конфликт' && tags.коллектив && (tags.труд || tags.карьера || tags.бизнес)) return 'рабочий конфликт';
    if (tag === 'конфликт' && (tags.государство || tags.политика) && !tags.родители) return 'борьба за власть';
    if (tag === 'труд' && tags.коллектив && !tags.призвание && !tags.творчество && !tags.мастерство) return 'рабочие будни';
    if (tag === 'труд' && (tags.неравенство || tags['профессиональное выгорание'])) return 'условия труда';
    if (tag === 'кризис' && tags.бизнес && !tags.самоанализ) return 'экономический кризис';
    if (tag === 'влияние' && tags.психология && !tags.лидерство) return 'внушение';
    if (tag === 'коммуникация' && tags.коллектив && (tags.труд || tags.карьера)) return 'профессиональное общение';
    if (tag === 'опыт' && (tags.духовность || tags['духовный путь']) && !tags.психология) return 'духовный опыт';
    if (tag === 'коммуникация' && tags.бизнес && tags.стратегия && !tags.реклама) return 'деловые переговоры';
    const usability = tags['пользовательский опыт'] || tags['проектирование интерфейсов'];
    if (tag === 'коммуникация' && (tags['визуальная коммуникация'] || tags['графический дизайн'] ||
        tags['информационный дизайн'] || tags['визуализация данных'] || tags.реклама || usability)) {
        return 'визуальная коммуникация';
    }
    if (usability && (tag === 'ошибки' || tag === 'эффективность')) return 'пользовательский опыт';
    if (tag === 'технология' && tags['промышленный дизайн'] && !tags['проектирование интерфейсов'] &&
        !tags.ии && !tags.программирование && !tags.робототехника) return 'промышленный дизайн';
    return tag;
}

// A secondary cue cannot create historical context on its own.
function contextTheme(tag, tags) {
    const family = tags.семья || tags.род || tags.родители || tags.дети || tags['семейная травма'] || tags.дом;
    const social = tags.общество || tags.культура || tags.нормы || tags['социальное устройство'] || tags.институты;
    const historical = tags.история || tags.эпоха || tags.война || tags.революция || tags.цивилизации ||
        tags['развитие обществ'] || tags['история человечества'] || tags.империи;
    if (tag === 'традиции') {
        if (tags.вера || tags.религия || tags.бог || tags.духовность || tags['духовный путь']) return 'Вера';
        if (family) return 'Семья';
        return historical ? 'История' : 'Общество';
    }
    if (tag === 'память') {
        if (historical) return 'История';
        return family || tags.поколения ? 'Семья' : 'Психология';
    }
    if (tag === 'поколения') {
        if (tags.эпоха || tags['развитие обществ']) return 'История';
        return social && !family ? 'Общество' : 'Семья';
    }
    if (tag === 'наследие') return historical && !family ? 'История' : 'Семья';
}

// Skill and self-expression can support a creative subject, but cannot establish it.
const creativeSubjects = [
    'творчество', 'искусство', 'вдохновение', 'дизайн', 'промышленный дизайн',
    'графический дизайн', 'информационный дизайн', 'проектирование интерфейсов',
    'визуальная коммуникация', 'визуализация данных', 'архитектура', 'типографика', 'эстетика',
];
function applies(tag, theme, tags) {
    if (theme === 'Творчество' && (tag === 'мастерство' || tag === 'самовыражение')) {
        return creativeSubjects.some(subject => tags[subject]);
    }
    const friends = tags.дружба || tags.товарищество;
    const romantic = tags.любовь || tags['романтические отношения'];
    if (tag === 'независимость' && theme === 'Самореализация') {
        return Boolean(tags.призвание || tags.карьера || tags.предпринимательство || tags.мастерство);
    }
    if (tag === 'выбор' && theme === 'Смысл жизни') {
        return Boolean(tags['экзистенциальный поиск'] || tags.предназначение || tags.смерть || tags['духовный путь']);
    }
    if (tag === 'доверие' && theme === 'Дружба') return Boolean(friends || tags.взаимопомощь);
    if (tag === 'близость' && theme === 'Любовь') return Boolean(romantic || tags.привязанность || tags.страсть);
    if (tag === 'утрата' || tag === 'верность') {
        if (theme === 'Дружба') return Boolean(friends || !romantic && tags.привязанность);
        if (theme === 'Любовь') return Boolean(romantic || !friends && !tags.привязанность);
    }
    if (tag === 'кризис' && theme === 'Смысл жизни') {
        return Boolean(tags['экзистенциальный поиск'] || tags.предназначение || tags['поиск себя'] || tags.одиночество);
    }
    if (tag === 'космос') {
        const science = tags.наука || tags['научный метод'] || tags.открытие;
        const future = tags.будущее || tags['долгосрочное будущее'] || tags['космические цивилизации'];
        return theme === 'Наука' ? Boolean(science || !future) : Boolean(future);
    }
    const contextual = contextTheme(tag, tags);
    if (contextual) return theme === contextual;
    if (tag === 'риск') {
        if (theme === 'История') return Boolean(tags.война);
        return Boolean(tags[theme.toLowerCase()]) ||
            Object.keys(THEME_MATRIX[theme]).some(key => key !== tag && tags[key]);
    }
    if (tag === 'ответственность' && theme === 'Лидерство') {
        return Boolean(tags.лидерство || tags.стратегия || tags['принятие решений'] || tags.харизма || tags.влияние);
    }
    if (tag === 'рациональность' && theme === 'Лидерство') {
        return Boolean(tags.лидерство || tags.стратегия || tags['принятие решений']);
    }
    return true;
}

export function themeEvidence(tags) {
    const evidence = {};
    const raw = cleanTags(tags);
    const cleaned = {};
    for (const [key, weight] of Object.entries(raw)) {
        const tag = contextualTag(key, raw);
        cleaned[tag] = Math.max(cleaned[tag] ?? 0, weight);
    }
    for (const [tag, weight] of Object.entries(cleaned)) {
        for (const [theme, coefficient] of Object.entries(TAG_TO_THEMES.get(tag))) {
            if (!applies(tag, theme, cleaned)) continue;
            (evidence[theme] ??= []).push(weight * coefficient);
        }
    }
    return evidence;
}

export function bookThemeScores(tags) {
    const evidence = themeEvidence(tags);
    // Additional tags reinforce a theme with diminishing weight: 1, 1/2, 1/4, ...
    const entries = Object.entries(evidence).map(([theme, scores]) => [
        theme,
        scores.sort((a, b) => b - a).reduce((sum, score, index) => sum + score * .5 ** index, 0),
    ]);
    const total = entries.reduce((sum, [, score]) => sum + score, 0);
    return Object.fromEntries(entries.map(([theme, score]) => [theme, score / total]));
}

export function rankedThemes(scores) {
    return Object.entries(THEMES).map(([name]) => [name, scores[name] ?? 0])
        .filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]);
}
