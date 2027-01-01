import { writeFileSync } from 'node:fs';
import { vectors } from '../server/encoder.js';
import { TAG_NAMES } from '../src/data/book-themes.js';

// Examples disambiguate short tags. These are inputs to the encoder, not topic weights.
const examples = {
    ии:'искусственный интеллект и нейросети', создание:'создание художественных произведений',
    творчество:'творческий процесс и художественный замысел', история:'исторические события и их последствия',
    эпоха:'историческая эпоха и перемены в обществе', классы:'социальные классы и сословия',
    опыт:'личный жизненный опыт', долг:'чувство долга', род:'родословная семьи',
    программирование:'программирование и разработка программного обеспечения',
    'добро и зло':'борьба добра со злом и противостояние силам зла',
    смерть:'смерть и смертность человека', приключения:'опасные приключения героев',
    власть:'политическая власть', контроль:'контроль государства над людьми', дом:'родной дом',
    любовь:'любовь между людьми', отношения:'межличностные отношения', зависимость:'зависимость от другого человека',
    риск:'опасность и риск для жизни', память:'воспоминания о прошлом', открытие:'научное открытие'
};
const result = {};
for(let i=0;i<TAG_NAMES.length;i+=16) {
    const tags = TAG_NAMES.slice(i,i+16);
    const embeddings = await vectors(tags.map(tag=>examples[tag] || tag));
    tags.forEach((tag,j)=>result[tag] = Buffer.from(embeddings[j].map(x=>Math.round(x*127))).toString('base64'));
}
writeFileSync(new URL('../server/tag-vectors.json',import.meta.url),JSON.stringify(result,null,1)+'\n');
