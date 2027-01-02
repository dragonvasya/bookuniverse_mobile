import { suggestBookTags } from '../src/data/book-annotation.js';

export function bookContent(text) {
    const sections = text.split(/^==\s*([^=\n]+?)\s*==\s*$/gm);
    const intro = sections[0].trim();
    const plot = sections.findIndex((s,i)=>i%2 && /^(сюжет|содержание|краткое содержание|plot|plot summary|synopsis|summary)$/iu.test(s));
    const content = plot < 0 ? intro : sections[plot+1].trim();
    return { content, description: plot < 0 ? intro : intro.slice(0,600)+'\n'+content };
}

// Require textual support before ranking short, ambiguous labels by semantic similarity.
export function evidence(text) {
    const hints = suggestBookTags(text);
    const signals = {
        смерть: /смерт|умира|погиб|м[её]ртв|бессмерт|\b(death|dead|dies|immortal)/giu,
        сопротивление: /противосто|сопротивл|борьб[аеуы] с |броси\p{L}* вызов|\bresist/giu,
        взаимопомощь: /спас[ате]|помо[гщ]|выруча|\brescue/giu,
        насилие: /убива|убийств|напада|нападен|\b(murder|attack)/giu,
        жертвенность: /жертву[ея]|жертвует|ценой жизни|\bsacrifice/giu,
        'долгосрочное будущее': /дал[её]к\p{L}* будущ|мир будущего|far future/giu,
        'добро и зло': /сил\p{L}* зла|борьб\p{L}* (?:со злом|добра)|good and evil/giu,
    };
    for (const [tag,pattern] of Object.entries(signals)) {
        const count = text.match(pattern)?.length || 0;
        if (count) hints[tag] = Math.min(5,2+count);
    }
    if (hints['долгосрочное будущее']) delete hints.будущее;
    if (!/родн\p{L}* дом|родин|домой|бездом|homeland/iu.test(text)) delete hints.дом;
    return hints;
}
