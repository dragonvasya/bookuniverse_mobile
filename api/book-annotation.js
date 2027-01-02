import { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY } from '../src/services/catalog-config.js';
import { findBookSynopsis } from '../src/data/book-annotation.js';
import { normalizeTitle } from '../src/data/reading-rankings.js';
import { analyze } from '../server/literary-analysis.js';


async function description(book) {
    const wiki = await findBookSynopsis(book, AbortSignal.timeout(7500), true).catch(() => '');
    if (wiki.length >= 220) return wiki;
    const { title, author } = book;
    const params = new URLSearchParams({ q:'intitle:"'+title+'" inauthor:"'+author+'"', maxResults:'8' });
    const res = await fetch('https://www.googleapis.com/books/v1/volumes?'+params, {signal:AbortSignal.timeout(5000)});
    if (!res.ok) return '';
    const { items = [] } = await res.json();
    return items.map(i=>i.volumeInfo).find(v => normalizeTitle(v?.title) === normalizeTitle(title) &&
        v.authors?.some(a=>normalizeTitle(a) === author) && v.description?.length>=180)?.description.slice(0,6000) || '';
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control','no-store');
    const token = req.body?.token;
    if (req.method !== 'POST' || typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token)) return res.status(403).end();
    const claim = await fetch(DEFAULT_SUPABASE_URL+'/functions/v1/book-annotation', {
        method:'POST', headers:{ apikey:DEFAULT_SUPABASE_ANON_KEY, Authorization:'Bearer '+DEFAULT_SUPABASE_ANON_KEY,
            'Content-Type':'application/json' }, body:JSON.stringify({claim:token}), signal:AbortSignal.timeout(8000)
    });
    if (!claim.ok) return res.status(403).end();
    const [title,author] = await claim.json();
    const original = req.body.title;
    const synopsis = await description({title:typeof original === 'string' && normalizeTitle(original) === title ? original : title,author});
    if (!synopsis) return res.json({missing:true});
    const key = process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
    const result = await analyze({title,author},synopsis,key);
    if (result.error) return res.status(result.error).end();
    return res.json(result);
}
