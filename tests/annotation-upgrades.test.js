import {test} from 'node:test';
import assert from 'node:assert/strict';
import {annotationUpgrades} from '../src/data/annotation-upgrades.js';
import {bookKey,openBookLibrary} from '../src/data/book-library.js';
import {cleanDraft, decodeShelf, encodeShelf, reactionWeight} from '../src/data/intellectual-map.js';
import {bookThemeScores} from '../src/data/book-themes.js';

for (const {title,author,tags,previous} of annotationUpgrades) {
    test(title+' uses shared weights across cached, personal and published maps', async()=>{
        for (const old of previous) {
            const entry={title,author,tags:old,note:'личное',reaction:'liked',showBook:true};
            const library=openBookLibrary({getItem:k=>k.endsWith(bookKey(entry))?JSON.stringify(entry):null});
            assert.deepEqual(library.lookup(entry).tags,tags);
            const [book]=cleanDraft({books:[entry]}).books;
            assert.deepEqual(book.tags,tags);
            assert.equal(book.note,entry.note);
            assert.equal(reactionWeight(book),2);
            const shared=await decodeShelf(await encodeShelf({person:{name:'Читатель'},books:[entry]}));
            assert.deepEqual(shared.books[0].tags,tags);
            const edited={...entry,tags:{семья:4}};
            assert.deepEqual(cleanDraft({books:[edited]}).books[0].tags,edited.tags);
        }
        const total=Object.values(bookThemeScores(tags)).reduce((a,b)=>a+b,0);
        assert.ok(Math.abs(total-1)<1e-9);
    });
}
