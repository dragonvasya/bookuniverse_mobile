import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedAnnotation } from '../src/services/book-annotations.js';
import { parseAnalysis } from '../server/literary-analysis.js';
import { findBookSynopsis } from '../src/data/book-annotation.js';
import { bookContent } from '../server/content.js';

test('select a single book, isolate the plot from biographies and film adaptations',async t=>{
    const intro = 'Дракула — роман Брэма Стокера.';
    const novel = {title:'Дракула (роман)',pageid:42,extract:intro};
    t.mock.method(globalThis,'fetch',async url=>{
        const params = new URL(url).searchParams;
        if (!params.has('pageids')) return Response.json({query:{pages:[
            {title:'Дракула',extract:'Дракула — персонаж романа Брэма Стокера.'},novel
        ]}});
        assert.equal(params.get('pageids'),'42');
        assert.equal(params.has('exintro'),false);
        return Response.json({query:{pages:[{...novel,extract:intro+'\n== Сюжет ==\nГерои объединяются.\n== Экранизации ==\nДругой сюжет.'}]}});
    });
    assert.equal(bookContent(await findBookSynopsis(book,undefined,true)).content,'Герои объединяются.');
});

const book = {title:'Дракула', author:'Брэм Стокер'};
const data = {tags:{смерть:4, страх:3},axes:[2,-3,3,1,5]};
test('the shared catalogue receives only title and author and filters tags',async t=>{
    t.mock.method(globalThis,'fetch',async (_,opts)=>{
        assert.deepEqual(JSON.parse(opts.body),book);
        assert.equal(opts.credentials,'omit');
        return Response.json({...data,tags:{смерть:4,лишнее:2,семья:6}});
    });
    assert.deepEqual(await sharedAnnotation({...book,reaction:'love',note:'private'},new AbortController().signal),
        {tags:{смерть:4},axes:data.axes});
});
test('invalid or missing content never supplies a saved annotation',async t=>{
    const signal = new AbortController().signal;
    t.mock.method(globalThis,'fetch',async ()=>Response.json({...data,axes:[7]}));
    assert.equal(await sharedAnnotation(book,signal),null);
    assert.equal(await sharedAnnotation({title:book.title},signal),null);
});
test('queue status is distinct from missing content',async t=>{
    t.mock.method(globalThis,'fetch',async ()=>Response.json({pending:true},{status:202}));
    assert.deepEqual(await sharedAnnotation(book,new AbortController().signal),{pending:true});
});
test('model output needs grounded unique tags and integer weights',()=>{
    const item={tag:'смерть',weight:4,reason:'Герои сталкиваются со смертью'};
    assert.deepEqual(parseAnalysis({items:[item]}),{смерть:4});
    for (const items of [[item,item],[{...item,weight:7}],[{...item,reason:''}],[{...item,tag:'что-то'}]])
        assert.equal(parseAnalysis({items}),null);
});
