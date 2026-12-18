const THEME_MATRIX = {
    'Смысл жизни': { 'экзистенциальный поиск': 1, предназначение: .9, смерть: .8, одиночество: .7, выбор: .7, кризис: .7, 'духовный путь': .6, счастье: .4 },
    'Самореализация': { призвание: 1, амбиции: .9, признание: .8, независимость: .7, мастерство: .7, труд: .6, лидерство: .4, творчество: .4 },
    'Любовь': { 'романтические отношения': 1, привязанность: .8, близость: .8, ревность: .6, страсть: .7, утрата: .5, верность: .6 },
    'Отношения': { близость: .9, конфликт: .8, коммуникация: .8, доверие: .8, принятие: .6, зависимость: .5, прощение: .5 },
    'Дружба': { верность: 1, товарищество: 1, взаимопомощь: .8, доверие: .7, жертвенность: .6, потеря: .4 },
    'Семья': { родители: 1, дети: 1, поколения: .9, наследие: .8, 'семейная травма': .7, дом: .7, род: .8 },
    'Власть': { контроль: 1, государство: .9, элиты: .8, манипуляция: .8, политика: .8, насилие: .6, революция: .5 },
    'Свобода': { независимость: 1, выбор: .9, сопротивление: .8, индивидуализм: .8, бунт: .7, самовыражение: .7 },
    'Вера': { бог: 1, религия: 1, духовность: .8, сомнение: .7, искупление: .7, грех: .7, надежда: .5 },
    'Мораль': { 'добро и зло': 1, ответственность: .9, совесть: .8, справедливость: .8, долг: .7, искупление: .6 },
    'Общество': { 'социальное устройство': 1, неравенство: .8, классы: .8, культура: .8, нормы: .7, коллектив: .7, институты: .8 },
    'История': { эпоха: 1, война: .8, революция: .8, память: .8, традиции: .7, наследие: .7, поколение: .6 },
    'Будущее': { прогноз: 1, 'технологический прогресс': .8, 'трансформация общества': .8, риск: .6, космос: .6, ии: .8 },
    'Наука': { 'научный метод': 1, открытие: .9, технология: .8, эксперимент: .8, рациональность: .7, космос: .5 },
    'Творчество': { искусство: 1, самовыражение: .8, талант: .8, вдохновение: .8, создание: .7, мастерство: .6 },
    'Лидерство': { влияние: 1, ответственность: .8, власть: .7, стратегия: .8, 'принятие решений': .8, харизма: .6 },
    'Взросление': { инициация: 1, 'поиск себя': .9, ошибки: .7, опыт: .8, самостоятельность: .8, кризис: .6 },
    'Психология': { личность: 1, травма: .8, эмоции: .8, бессознательное: .8, мотивация: .8, самоанализ: .8 },
    'Достижения': { успех: 1, результат: .9, эффективность: .8, карьера: .8, продуктивность: .7, амбиции: .7 },
    'Цивилизации': { 'развитие обществ': 1, 'столкновение культур': .9, 'история человечества': .8, 'космические цивилизации': .8, 'долгосрочное будущее': .7, империи: .7 },
};

const COLORS = [
    '#e1a4ff', '#f4cd85', '#ff9ba8', '#ffb9a4', '#f8da93', '#ffcfac', '#9caaff', '#93d4ff', '#d6b9ff', '#dbaef1',
    '#8fcaff', '#deb48f', '#86e5d0', '#a3edf1', '#b8adff', '#f3b382', '#bde598', '#b7bfff', '#f2d975', '#94d6b3',
];

export const THEMES = Object.fromEntries(Object.keys(THEME_MATRIX).map((name, index) => [name, { name, color: COLORS[index] }]));
export const TAG_TO_THEMES = new Map();
for (const [theme, tags] of Object.entries(THEME_MATRIX)) {
    for (const [tag, weight] of Object.entries(tags)) {
        if (!TAG_TO_THEMES.has(tag)) TAG_TO_THEMES.set(tag, {});
        TAG_TO_THEMES.get(tag)[theme] = weight;
    }
}
export const TAG_NAMES = [...TAG_TO_THEMES.keys()].sort((a, b) => a.localeCompare(b, 'ru'));
export const tagLabel = tag => ({ бог: 'Бог', ии: 'ИИ' })[tag] ?? tag;

export function cleanTags(tags) {
    if (!tags || typeof tags !== 'object') return {};
    return Object.fromEntries(Object.entries(tags).filter(([tag, weight]) =>
        TAG_TO_THEMES.has(tag) && Number.isInteger(weight) && weight >= 1 && weight <= 5));
}

export function bookThemeScores(tags) {
    const evidence = {};
    for (const [tag, weight] of Object.entries(cleanTags(tags))) {
        for (const [theme, coefficient] of Object.entries(TAG_TO_THEMES.get(tag))) {
            (evidence[theme] ??= []).push(weight * coefficient);
        }
    }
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
