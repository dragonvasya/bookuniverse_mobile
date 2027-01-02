import { meanings } from './tag-context.js';
import { normalizeTitle } from './reading-rankings.js';
import { TAG_NAMES } from './book-themes.js';

const SIGNALS = {
    дизайн: 'дизайн(?:а|у|ом|е)?(?!\\p{L})',
    'визуальная коммуникация': 'визуальн\\S* коммуникаци',
    'информационный дизайн': 'информационн\\S* дизайн',
    'графический дизайн': 'графическ\\S* дизайн',
    'промышленный дизайн': '(?:промышленн|предметн)\\S* дизайн',
    'проектирование интерфейсов': 'интерфейс|ui\\b',
    'пользовательский опыт': 'пользовательск\\S* опыт|юзабилити|ux\\b',
    'визуализация данных': 'визуализаци\\S* данных',
    архитектура: '(?<!компьютерной )архитектур[аыеу](?! (?:компьютер|систем|по\\b|процессор|программ))',
    эстетика: 'эстетик',
    типографика: 'типографик',
    реклама: 'реклам',
    утрата: 'утрат[аыоуе]|потер[яиюе](?![\\p{L}])',
    'профессиональный опыт': 'истори[яиюе] (?:метода|профессии|дисциплины|остеопатии)',
    'космические цивилизации': '(?:космическ|внеземн|межзвездн)\\S* цивилизаци',
    'долгосрочное будущее': '(?:далек|долгосрочн)\\S* будущ',
    'развитие обществ': 'развити\\S* обществ[ао]',
    традиции: 'традици[ияею]',
    память: 'памят[ьи]|воспоминани',
    религия: 'религи',
    духовность: 'духовност',
    семья: 'семь[яиюе]|семейн',
    поколения: 'поколени',
    история: 'истори[яиюе]\\s+(?:страны|войны|империи|цивилизаци|россии)',
    приключения: 'приключени|приключенческ',
    путешествие: 'путешестви',
    экспедиция: 'экспедици',
    риск: 'риск(?:а|и|ом|ов)?(?![\\p{L}])',
    рациональность: 'рациональн',
    эксперимент: 'эксперимент',
    лидерство: 'лидерств',
    // Job descriptions and generic "creation of a company" are not artistic subjects.
    творчество: 'творчеств|творческ\\S* (?:процесс|поиск|замысел|кризис|пут|метод|свобод)|сценарн\\S* мастерств',
    создание: 'создани\\S* (?:роман|картин|фильм|произведени|музык|спектакл|сценари|скульптур|стих)',
    талант: 'талант\\S* (?:художник|писател|музыкант|поэт|живописц|композитор)',
    'экзистенциальный поиск': 'смысл жизни|зачем жить|смысл существовани',
    'поиск себя': 'найти себя|обрет.* себя|поиск.* идентичност|поиск.* смысл',
    'духовный путь': 'духовн\\S*\\s+(поиск|пут|пробужден)',
    'романтические отношения': 'любовн\\S*\\s+(истори|лини|роман)|влюб',
    'социальное устройство': 'общественн\\S*\\s+(строй|устройств)|социальн\\S*\\s+(строй|устройств|иерархи)',
    товарищество: 'дружб|друзь|товарищ',
    дети: 'дет(и|ей|ям|ьми|ство)|ребен(ок|к)',
    родители: 'родител|отец|отца|мать|матери',
    'семейная травма': 'семейн\\S*\\s+(насили|травм)|травм\\S*\\s+детств',
    эпоха: 'эпох|историческ\\S*\\s+(проз|роман|событи)',
    'вымышленная война': '(?:вымышленн|межзвездн|космическ)\\S* войн',
    война: 'войн|военн\\S*\\s+конфликт',
    политика: 'политик|политическ|политиз',
    революция: 'революци|революцион',
    культура: 'культур',
    контроль: 'контрол|тоталитар|цензур|слежк',
    неравенство: 'неравенств|дискриминаци|угнетени',
    выбор: 'выбор(?!ы|ов|ах)|дилемм',
    'добро и зло': 'добра и зла|добром и злом|нравственн\\S*\\s+выбор|моральн\\S*\\s+дилемм',
    ответственность: 'ответственност',
    прощение: 'прощени|простить',
    насилие: 'насили',
    независимость: 'независим|освобожд',
    травма: 'травм|посттравмат',
    инициация: 'инициаци|переход.*взросл\\S*\\s+жизн',
    взросление: 'взрослени',
    ии: 'ии(?![\\p{L}])|искусственн\\S*\\s+интеллект|машинн\\S*\\s+обучени|нейросет|нейронн\\S*\\s+сет',
    космос: 'космос|космическ|межзвездн',
    технология: 'технологи|инженери',
    программирование: 'программирован',
    алгоритмы: 'алгоритм',
    робототехника: 'робототехник',
    'математика вычислений': 'линейн\\S*\\s+алгебр|дискретн\\S*\\s+математик',
    предпринимательство: 'предприниматель|стартап',
    экономика: 'экономик|экономическ',
    финансы: 'финанс',
    бизнес: 'бизнес',
    'управление продуктом': 'управлени\\S*\\s+продуктом',
    'онлайн-обучение': 'онлайн[- ]обучени',
    образование: 'образовательн|систем\\S*\\s+образовани|высш\\S*\\s+образовани',
    инвестиции: 'инвестици',
    педагогика: 'педагогик|педагогическ',
    преподавание: 'преподавани',
    искусство: 'искусств(?!енн|о (?:переговор|общени|управлени|влияни|продаж|ведени|войны|убеждени))|живопис|скульптур',
    искупление: 'искуп|загладить вин',
    'столкновение культур': 'столкновени\\S*\\s+культур|культурн\\S*\\s+конфликт',
};

const ENGLISH_SIGNALS = {
    дизайн: '(?<!software )(?<!system )(?<!algorithm )design\\b',
    'визуальная коммуникация': 'visual communication',
    'информационный дизайн': 'information design',
    'графический дизайн': 'graphic design',
    'промышленный дизайн': '(?:industrial|product) design',
    'проектирование интерфейсов': '(?:user interface|interface design)',
    'пользовательский опыт': 'user experience|usability',
    'визуализация данных': 'data visuali[sz]ation',
    архитектура: '(?<!computer )(?<!software )(?<!system )(?<!network )(?<!processor )architecture\\b',
    эстетика: 'aesthetic',
    типографика: 'typography',
    реклама: 'advertising|advertisement',
    'экзистенциальный поиск': 'meaning of life|existential',
    'поиск себя': 'self[- ]discovery|search for identity|find themselves|character development',
    одиночество: 'loneliness|isolation',
    'романтические отношения': 'fall[s]? in love|romantic relationship|love story|romantic novel|marriage|courtship',
    товарищество: 'friendship|close friend',
    травма: 'trauma',
    утрата: 'bereavement|grief|loss of (?:a loved one|a friend|a parent)',
    'профессиональный опыт': 'history of (?:the )?(?:profession|method|discipline|osteopathy)',
    'космические цивилизации': '(?:alien|extraterrestrial|interstellar) civili[sz]ation',
    'долгосрочное будущее': 'distant future|long term future',
    традиции: 'traditions?',
    духовность: 'spirituality',
    религия: 'religion|religious',
    поколения: 'generations?',
    приключения: 'adventure',
    путешествие: 'journey|voyage',
    экспедиция: 'expedition',
    риск: 'risks?(?![\\p{L}])',
    рациональность: 'rationality',
    лидерство: 'leadership',
    творчество: 'creativity|creative (?:process|writing|freedom)|screenwriting',
    род: 'family saga|family lineage',
    родители: 'parent|mother|father',
    'семейная травма': 'domestic abuse|family trauma',
    контроль: 'surveillance|totalitarianism|social control',
    насилие: 'violence|violent',
    независимость: 'independence|personal freedom',
    искупление: 'redemption|atone',
    'добро и зло': 'good and evil|moral dilemma',
    ответственность: 'responsibility',
    неравенство: 'inequality|discrimination',
    классы: 'class struggle|social class',
    эпоха: 'historical fiction|historical era',
    'вымышленная война': '(?:fictional|interstellar|space) war',
    война: 'war(?:s)?(?![\\p{L}])|armed conflict',
    'технологический прогресс': 'technological advancement|technological progress',
    ии: 'ai(?![\\p{L}])|artificial intelligence|machine learning|deep learning|neural networks?|large language models?',
    технология: 'technolog(?:y|ies)',
    программирование: 'programming|computer systems',
    алгоритмы: 'algorithms?',
    робототехника: 'robotics',
    'математика вычислений': 'linear algebra|discrete mathematics|probability for computer scientists',
    бизнес: 'business',
    предпринимательство: 'entrepreneur|startup',
    экономика: 'economics',
    финансы: 'finance|financial',
    образование: 'education',
    инвестиции: 'investment',
    'управление продуктом': 'product management',
    преподавание: 'teaching',
    'онлайн-обучение': 'online learning',
    космос: 'outer space|interstellar|space travel',
    эксперимент: 'experiment',
    искусство: 'paintings?|sculpture|works of art',
    мастерство: 'craftsmanship',
    стратегия: 'strategy|strategic',
    инициация: 'coming[- ]of[- ]age|rite of passage',
    память: 'memory loss|collective memory',
    амбиции: 'ambition',
    карьера: 'career',
    империи: 'empire',
    'столкновение культур': 'culture clash|cultural conflict',
};

// Recognize the whole phrase first, so 'принятие себя' does not also score 'принятие'.
const specificPatterns = meanings.map(([tag, , , , pattern]) => [
    tag, new RegExp('(?<![\\p{L}\\p{N}])(?:' + pattern.source + '|' + tag + '(?![\\p{L}\\p{N}]))', 'gu'),
]);
const specificTags = new Set(specificPatterns.map(([tag]) => tag));
const tagPatterns = TAG_NAMES.filter(tag => !specificTags.has(tag)).map(tag => {
    const signal = SIGNALS[tag] ?? (tag + '(?![\\p{L}\\p{N}])');
    return [tag, new RegExp('(?<![\\p{L}\\p{N}])(?:' + [signal, ENGLISH_SIGNALS[tag]].filter(Boolean).join('|') + ')', 'gu')];
});

// Suggestions use vocabulary found in a synopsis. The reader can adjust each weight.
export function suggestBookTags(description) {
    let source = normalizeTitle(description);
    const tags = [];
    for (const [tag, pattern] of specificPatterns) {
        let hits = 0;
        source = source.replace(pattern, () => { hits++; return ' '; });
        if (hits) tags.push([tag, Math.min(5, hits + 2)]);
    }
    for (const [tag, pattern] of tagPatterns) {
        const hits = [...source.matchAll(pattern)].length;
        if (hits) tags.push([tag, Math.min(5, hits + 2)]);
    }
    const specificDesign = tags.some(([tag]) => tag.endsWith(' дизайн') || tag === 'проектирование интерфейсов');
    const found = new Set(tags.map(([tag]) => tag));
    const redundant = new Set();
    if (found.has('вымышленная война')) redundant.add('война');
    if (found.has('космические цивилизации')) redundant.add('цивилизации');
    if (found.has('долгосрочное будущее')) redundant.add('будущее');
    if (found.has('технология')) redundant.add('технологии');
    if (found.has('профессиональный опыт') || found.has('пользовательский опыт')) redundant.add('опыт');
    if (found.has('визуальная коммуникация')) redundant.add('коммуникация');
    if (specificDesign) redundant.add('дизайн');
    const filtered = tags.filter(([tag]) => !redundant.has(tag));
    return Object.fromEntries(filtered.sort((a, b) => b[1] - a[1]).slice(0, 8));
}

export async function findBookSynopsis({ title, author }, signal, full = false) {
    const safeTitle = title.replace(/["\\]/g, ' ').trim();
    const authorWords = normalizeTitle(author).match(/\p{L}{3,}/gu) ?? [];
    const surname = authorWords.at(-1) ?? '';
    const authorStem = surname.length >= 5 ? surname.slice(0, -2) : surname;
    const authorPattern = authorStem ? new RegExp('(?<!\\p{L})' + authorStem, 'u') : null;
    const language = /\p{Script=Cyrillic}/u.test(title) ? 'ru' : 'en';
    const base = {
        action: 'query', prop: 'extracts|pageprops', ppprop: 'disambiguation',
        exintro: '1', exlimit: '10', explaintext: '1', exchars: '1200',
        format: 'json', formatversion: '2', origin: '*',
    };
    const matchesBook = page => {
        const pageTitle = page.title.replace(/\s+\([^)]*\)$/u, '');
        if (normalizeTitle(pageTitle) !== normalizeTitle(title) || Object.hasOwn(page.pageprops ?? {}, 'disambiguation')) return false;
        if (/\((?:фильм|телесериал|сериал|мультфильм|спектакль|опер[аы]|игра|песня|альбом|(?:\d{4} )?film|TV|television|musical|video game|song|album)/iu.test(page.title)) return false;
        const extract = normalizeTitle(page.extract).slice(0, 450);
        if (/персонаж|антагонист|герой романа|экранизаци|fictional character|film adaptation/u.test(extract.split(/[.!?] /u)[0])) return false;
        return /роман|книг[аиуеы]|повесть|рассказ|произведени|сборник|пьеса|\b(?:novel|book|memoir|anthology|short story|play)\b/u.test(extract)
            && (!authorPattern || authorPattern.test(extract));
    };
    async function queryWiki(options) {
        const params = new URLSearchParams({ ...base, ...options });
        if (options.pageids) { params.delete('exintro'); params.delete('exchars'); }
        const response = await fetch('https://' + language + '.wikipedia.org/w/api.php?' + params, { signal, ...(full ? { headers: { 'User-Agent': 'BookUniverse/1.0 (https://bookuniverse-mobile.vercel.app)' } } : {}), credentials: 'omit' });
        if (!response.ok) return '';
        const { query } = await response.json();
        const matches = (query?.pages ?? []).filter(matchesBook);
        const books = matches.filter(p => /\((?:роман|книга|повесть|novel|book|short story)\)$/iu.test(p.title));
        const selected = books.length === 1 ? books[0] : matches.length === 1 ? matches[0] : null;
        if (!selected) return '';
        if (!full || options.pageids || !selected.pageid) return selected.extract.slice(0, 30000);
        // MediaWiki returns the full extract for just one page per query.
        return await queryWiki({pageids:String(selected.pageid), exlimit:'1'}) || selected.extract;
    }
    const suffixes = language === 'ru' ? ['роман', 'книга', 'повесть'] : ['novel', 'book', 'short story'];
    const titles = [safeTitle, ...suffixes.map(suffix => safeTitle + ' (' + suffix + ')')].join('|');
    const direct = await queryWiki({ titles, redirects: '1' });
    return direct || queryWiki({ generator: 'search', gsrsearch: 'intitle:"' + safeTitle + '" ' + surname, gsrnamespace: '0', gsrlimit: '8' });
}
