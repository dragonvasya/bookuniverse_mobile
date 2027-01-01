import { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY } from './catalog-config.js';
import { cleanTags } from '../data/book-themes.js';
import { cleanReadingAxes } from '../data/reading-axes.js';

export async function sharedAnnotation({title, author}, signal) {
    if (!title?.trim() || !author?.trim()) return null;
    for (const delay of [0, 1500, 3500, 6000]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if (signal.aborted) return null;
        const response = await fetch(DEFAULT_SUPABASE_URL + '/functions/v1/book-annotation', {
            method: 'POST', credentials: 'omit', signal,
            headers: { 'Content-Type': 'application/json', apikey: DEFAULT_SUPABASE_ANON_KEY,
                Authorization: 'Bearer ' + DEFAULT_SUPABASE_ANON_KEY },
            body: JSON.stringify({ title, author })
        });
        if (!response.ok) return null;
        const result = await response.json();
        if (result.pending) continue;
        const tags = cleanTags(result.tags);
        const axes = cleanReadingAxes(result.axes);
        return axes && Object.keys(tags).length ? { tags, axes } : null;
    }
    return null;
}
