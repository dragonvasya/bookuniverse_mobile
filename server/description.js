import { findBookSynopsis } from '../src/data/book-annotation.js';
import { normalizeTitle } from '../src/data/reading-rankings.js';



export async function description(book) {
    const wiki = await findBookSynopsis(book, AbortSignal.timeout(7500), true).catch(() => '');
    if (wiki.length >= 220) return wiki;
    const { title, author } = book;
    const params = new URLSearchParams({ q:'intitle:"'+title+'" inauthor:"'+author+'"', maxResults:'8' });
    const res = await fetch('https://www.googleapis.com/books/v1/volumes?'+params, {signal:AbortSignal.timeout(5000)});
    if (!res.ok) return '';
    const { items = [] } = await res.json();
    return items.map(i=>i.volumeInfo).find(v => normalizeTitle(v?.title) === normalizeTitle(title) &&
        v.authors?.some(a=>normalizeTitle(a) === normalizeTitle(author)) && v.description?.length>=180)?.description.slice(0,6000) || '';
}
