const FICTION = /научн\S*\s+фантаст|космическ\S*\s+(?:корабл|опера|путешеств)|инопланетян|фэнтези|антиутоп|дарк фэнтези|параллельн\S*\s+мир|путешеств\S*\s+во времени|\b(?:science fiction|speculative fiction|space opera|fantasy|dystopian|time travel|alien civilization)\b/iu;
const MIXED = /магическ\S*\s+реализм|мистическ\S*\s+(?:роман|элемент)|сверхъестествен|призрак|сюрреал|фантасмагор|\b(?:magical realism|supernatural|surreal|ghosts?)\b/iu;
const REALISM = /реалистическ|историческ\S*\s+(?:роман|повест)|биограф|автобиограф|мемуар|на реальн\S+\s+событи|психологическ\S*\s+роман|научно-популярн|нон-фикшн|\b(?:realist(?:ic)?|historical novel|memoir|biograph\w*|nonfiction|non-fiction|documentary)\b/iu;

const ACTION = [
    /приключен|авантюр|\b(?:adventure|quest)\b/iu,
    /погон|побег|расследован|детектив|триллер|\b(?:chase|escape|investigation|detective|thriller)\b/iu,
    /выживан|битв|сражен|\b(?:survival|battle|warfare)\b/iu,
];
const REFLECTION = [
    /поток\S*\s+сознания|внутренн\S*\s+монолог|внутренн\S*\s+мир|\b(?:inner monologue|stream of consciousness|interior life)\b/iu,
    /философск|размышл|эссе|воспоминан|\b(?:philosophical|meditat\w*|reflect\w*|essay)\b/iu,
    /психологическ\S*\s+(?:роман|портрет|анализ)|кризис\S*\s+идентичност|\b(?:psychological portrait|self-discovery|introspection)\b/iu,
];
const HOPE = [
    /надежд|оптимиз|жизнеутверж|\b(?:hopeful|optimistic|uplifting)\b/iu,
    /искрометн\S*\s+юмор|добрая\s+комеди|счастливый финал|\b(?:heartwarming|feel-good|happy ending|light-hearted)\b/iu,
];
const TRAGEDY = [
    /трагед|трагическ|пессимиз|безысход|\b(?:tragedy|tragic|bleak|pessimistic|despair)\b/iu,
    /скорб|оплак|казн|гибел|потеря близкого|\b(?:grief|bereavement|execution|devastating loss)\b/iu,
];
const FORM = [
    /поток\S*\s+сознания|экспериментальн\S*\s+(?:форм|проз)|авангард|\b(?:experimental|stream of consciousness|avant-garde)\b/iu,
    /нелинейн|метапроз|метароман|полифони|\b(?:nonlinear|metafiction|polyphonic)\b/iu,
    /постмодерниз|модернист|фрагментарн\S*\s+(?:форма|повествован)|интертекст|\b(?:modernist|postmodern|fragmented narrative|intertextual)\b/iu,
];
const ACCESSIBLE = [
    /простым языком|доступным языком|для юных читател|детск\S*\s+повест|\b(?:plain language|written for children|children's novel)\b/iu,
    /практическ\S*\s+(?:пособи|руководство)|\b(?:practical guide|step-by-step)\b/iu,
];

const PUBLICATION_YEAR = /(?:впервые\s+)?(?:опубликован\p{L}*|издан\p{L}*|выш\p{L}*)\s+(?:(?:в\s+)?(?:[^\d\n]{1,30}\s)?)(1[0-9]{3}|20[0-9]{2})\b|\b(?:first\s+)?published\s+(?:in\s+)?(?:[a-z,]+\s+){0,2}(1[0-9]{3}|20[0-9]{2})\b|(?<!\d)(1[0-9]{3}|20[0-9]{2})(?:\s+(?:года|году))?[\s-]*(?:г\.\s*)?(?:novel\b|роман\b|повесть\b)/iu;
const ANCIENT_OR_CLASSIC = /древнегреческ\S*\s+(?:эпос|поэм|трагед)|классическ\S*\s+(?:роман|произведен)|\b(?:ancient greek epic|literary classic|classic novel)\b/iu;
const bounded = score => Math.max(-5, Math.min(5, score));
const matches = (patterns, source) => patterns.reduce((count, pattern) => count + Number(pattern.test(source)), 0);

export function estimateReadingAxes(description, genre = '') {
    if (typeof description !== 'string' || description.trim().length < 100) return null;
    const source = description + ' ' + genre;
    const yearMatch = description.match(PUBLICATION_YEAR);
    const year = yearMatch?.slice(1).find(Boolean);
    const orientation = ANCIENT_OR_CLASSIC.test(source) ? 5 : year ? bounded(Math.round((1975 - Number(year)) / 9)) : 0;
    return [
        MIXED.test(source) ? 0 : FICTION.test(source) ? 4 : REALISM.test(source) ? -4 : -2,
        bounded(2 * (matches(REFLECTION, source) - matches(ACTION, source))),
        bounded(2 * (matches(TRAGEDY, source) - matches(HOPE, source))),
        bounded(2 * (matches(FORM, source) - matches(ACCESSIBLE, source))),
        orientation,
    ];
}
