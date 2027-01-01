import { readFileSync } from 'node:fs';
import { vectors, model } from './encoder.js';
import { TAG_NAMES } from '../src/data/book-themes.js';
import { suggestBookTags } from '../src/data/book-annotation.js';
import { estimateReadingAxes } from '../src/data/reading-axis-annotation.js';

const encoded = JSON.parse(readFileSync(new URL('./tag-vectors.json', import.meta.url),'utf8'));
const labels = TAG_NAMES.map(tag => [tag, new Int8Array(Buffer.from(encoded[tag], 'base64'))]);
const dot = (x,y) => x.reduce((total,value,i)=>total+value*y[i],0);
const similarity = (a,b) => dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b));

export async function classify(synopsis) {
    const plot = synopsis.split(/(?:^|\n)=* *(?:Сюжет|Содержание|Plot|Synopsis) *=*\s*\n/iu)[1] || synopsis;
    const content = plot.split(/\n=+ *(?:Экранизации|Издания|История создания|Примечания|Adaptations|Publication|References)/iu)[0];
    const chunks = [];
    for(const sentence of content.match(/[^.!?\n]{1,290}[.!?]?/gu) || []) {
        if (sentence.trim().length<16) continue;
        if (!chunks.length || chunks.at(-1).length+sentence.length>340) chunks.push(sentence);
        else chunks[chunks.length-1]+=' '+sentence;
        if (chunks.length>=12) break;
    }
    if (chunks.join(' ').length<150) return {missing:true};
    const passages = await vectors(chunks);
    const hints = suggestBookTags(content);
    const ranked = labels.map(([tag,vector])=>{
        const scores = passages.map(p=>similarity(p,vector));
        const score = .65*Math.max(...scores)+.35*scores.reduce((x,y)=>x+y,0)/scores.length;
        return {tag,vector,score:score+(hints[tag] || 0)*.022};
    }).sort((a,b)=>b.score-a.score);
    const selected = [];
    for (const entry of ranked) {
        if(entry.score < Math.max(.23,ranked[0].score-.115) || selected.length>=6) break;
        if(selected.some(prev=>similarity(prev.vector,entry.vector)>.78)) continue;
        selected.push(entry);
    }
    if (!selected.length || ranked[0].score < .28) return {missing:true};
    const tags = Object.fromEntries(selected.map(({tag,score})=>[tag,5-Math.round((ranked[0].score-score)*28)]));
    return {tags,axes:estimateReadingAxes(synopsis),model};
}
