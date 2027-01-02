import test from 'node:test';
import assert from 'node:assert/strict';
import { msuMap } from '../src/data/msu-map.js';
import { msuSeason } from '../src/data/db.js';
import { bookKey, openBookLibrary } from '../src/data/book-library.js';
import { reactionWeight, themeGroups } from '../src/data/intellectual-map.js';
import { cleanTags } from '../src/data/book-themes.js';
import { layout } from '../src/modules/constellation.js';

test('MSU vote distinguishes joint book winners from the best discussion',()=>{
    assert.deepEqual(msuSeason.filter(b=>b.isBestOfClub).map(b=>b.title).sort(),['Воскресение','Убить дракона']);
    assert.deepEqual(msuSeason.filter(b=>b.isBestMeeting).map(b=>b.title),['На маяк']);
    const {books}=msuMap.shelf;
    assert.equal(books.length,13);
    assert.equal(books.reduce((s,b)=>s+reactionWeight(b),0),24);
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
