import test from 'node:test';
import assert from 'node:assert/strict';
import { msuMap } from '../src/data/msu-map.js';
import { msuSeason, msuArchive } from '../src/data/db.js';
import { msuAxes, previousMsuTags } from '../src/data/msu-revisions.js';
import { bookKey, openBookLibrary, refreshCatalogTags } from '../src/data/book-library.js';
import { bookThemeScores } from '../src/data/book-themes.js';
import { cleanDraft } from '../src/data/intellectual-map.js';

const books = [...msuSeason, ...msuArchive];
const library = openBookLibrary(null);
const scores = title => bookThemeScores(msuMap.shelf.books.find(b=>b.title===title).tags);

test('MSU uses the meaning of a word in a particular work',()=>{
    for (const [title,exclude,include] of [
        ['Убийство на улице Морг','Лидерство','Психология'],
        ['Все решено','Лидерство','Свобода'],
        ['Белая гвардия','Любовь','Мораль'],
        ['Макбет','Достижения','Власть'],
        ['Иуда Искариот','Любовь','Мораль'],
        ['Понедельник начинается в субботу','Творчество','Самореализация'],
        ['Москва-Петушки','Приключения','Смысл жизни'],
        ['Из пушки на Луну','Психология','Приключения'],
        ['О вселенной в двух словах','Психология','Наука'],
        ['Милый друг','Бизнес','Общество'],
    ]) {
        assert.equal(scores(title)[exclude],undefined,title);
        assert.ok(scores(title)[include]>0,title);
    }
});
test('review updates previous map defaults and aliases but preserves edits and reader weight',()=>{
    for(const [id,tags] of Object.entries(previousMsuTags)) {
        const book=books.find(b=>b.id===id);
        const current=library.lookup(book).tags;
        assert.notDeepEqual(tags,current,id);
        for(const item of [book,book.source].filter(Boolean)) {
            assert.deepEqual(refreshCatalogTags(item,tags),current,id);
            const edited={...tags,память:1};
            assert.deepEqual(refreshCatalogTags(item,edited),edited,id);
            const [updated]=cleanDraft({books:[{...item,tags,reaction:'liked',note:'моя заметка'}]}).books;
            assert.deepEqual(updated.tags,current,id);
            assert.equal(updated.reaction,'liked');
            assert.equal(updated.note,'моя заметка');
        }
    }
    for(const [id,axes] of Object.entries(msuAxes)){
        const book=books.find(b=>b.id===id);
        assert.deepEqual(library.axesFor(book),axes,bookKey(book));
        if(book.source)assert.deepEqual(library.axesFor(book.source),axes);
    }
});
