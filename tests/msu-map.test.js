import test from 'node:test';
import assert from 'node:assert/strict';
import { msuMap } from '../src/data/msu-map.js';
import { msuSeason, getDB, msuArchive } from '../src/data/db.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { reactionWeight, themeGroups } from '../src/data/intellectual-map.js';
import { cleanTags } from '../src/data/book-themes.js';
import { layout } from '../src/modules/constellation.js';

test('MSU vote distinguishes joint book winners from the best discussion',()=>{
    assert.deepEqual(msuSeason.filter(b=>b.isBestOfClub).map(b=>b.title).sort(),['Воскресение','Убить дракона']);
    assert.deepEqual(msuSeason.filter(b=>b.isBestMeeting).map(b=>b.title),['На маяк']);
    const {books}=msuMap.shelf;
    assert.equal(books.length,115);
    assert.equal(books.reduce((s,b)=>s+reactionWeight(b),0),126);
    assert.equal(new Set(books.map(bookKey)).size,115);
    assert.equal(books.filter(b=>b.year==='2026').length,13);
    assert.equal(books.filter(b=>b.year==='Без даты').length,102);
    assert.equal(books.filter(b=>b.title.startsWith('Все решено')).length,1);
    for(const title of ['Маленький принц','Вредные советы','Чучело','Дракула']) {
        assert.equal(books.filter(b=>b.title===title).length,1);
    }
    assert.ok(books.every(b=>b.story && b.theme));
    assert.ok(books.filter(b=>b.year==='Без даты').every(b=>reactionWeight(b)===1));
    assert.equal(books.find(b=>b.title==='На маяк').editorialScore,4);
    assert.ok(books.filter(b=>b.editorialScore===5).length===2);
    assert.ok(Math.abs(themeGroups(books).reduce((s,g)=>s+g.share,0)-1)<1e-8);
});
test('all MSU stars reuse personal catalogue tags without copying club weights',()=>{
    const {books}=msuMap.shelf;
    const library=openBookLibrary(null);
    for (const b of books) {
        assert.deepEqual(library.lookup(b).tags,cleanTags(b.tags));
        assert.equal(library.lookup(b).editorialScore,undefined);
        assert.ok(library.axesFor(b));
    }
    const visible=layout(books,{viewport:360,rose:true}).groups.flatMap(g=>g.points.map(p=>p.key));
    assert.deepEqual(new Set(visible),new Set(books.map(bookKey)));
});

test('archive covers every MSU reading record apart from the King discussion and repeated Sapolsky title',()=>{
    const source = getDB().books.filter(b=>b.clubId==='cl17' && !b.eventOnly && b.genreRibbon!=='Спецформат');
    const covered = new Set([...msuArchive.map(b=>b.source.id),...msuSeason.map(b=>b.id)]);
    assert.deepEqual(source.filter(b=>!covered.has(b.id)).map(b=>b.id),['b858','b940']);
});
