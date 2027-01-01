import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedAnnotation } from '../src/services/book-annotations.js';
import handler from '../api/book-annotation.js';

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
test('anonymous callers cannot provide instructions or trigger inference',async t=>{
    const f = t.mock.method(globalThis,'fetch',async ()=>new Response(null,{status:403}));
    const res = { setHeader(){}, status(s){assert.equal(s,403);return this}, end(){} };
    await handler({method:'POST',body:book},res);
    assert.equal(f.mock.callCount(),0);
    await handler({method:'POST',body:{token:'a'.repeat(36),...book}},res);
    assert.equal(f.mock.callCount(),1);
});
