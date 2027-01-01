import { createClient } from 'npm:@supabase/supabase-js@2.117.3'
import { normalizeTitle, normalizeAuthorName } from '../../../src/data/reading-rankings.js'
import { cleanTags } from '../../../src/data/book-themes.js'
import { cleanReadingAxes } from '../../../src/data/reading-axes.js'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
})
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (body: unknown, status=200) => Response.json(body, {headers, status})
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, {headers})
  if (req.method !== 'POST') return reply({},405)
  try {
    const {title, author, claim} = await req.json()
    if (typeof claim === 'string') {
      const {data} = await db.from('book_annotation_jobs').update({claimed:true})
        .eq('token',claim).eq('claimed',false).gt('created_at',new Date(Date.now()-60000).toISOString())
        .select('book_key').maybeSingle()
      return data ? reply(JSON.parse(data.book_key)) : reply({},403)
    }
    if (typeof title !== 'string' || typeof author !== 'string' || title.length>220 || author.length>130 ||
        !normalizeTitle(title) || !/\p{L}{3}/u.test(author) || /[|\n\r]/.test(title+author)) return reply({},400)
    const key = JSON.stringify([normalizeTitle(title),normalizeTitle(normalizeAuthorName(author))])
    const lookup = async () => (await db.from('book_annotations').select('tags,axes').eq('book_key',key).maybeSingle().throwOnError()).data
    const cached = await lookup()
    if (cached) return reply(cached)
    const {data:token} = await db.rpc('reserve_book_annotation',{p_key:key}).throwOnError()
    if (!token) return reply(await lookup() ?? {pending:true},202)
    const result = await fetch('https://bookuniverse-mobile.vercel.app/api/book-annotation',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,title}),
      redirect:'error',signal:AbortSignal.timeout(40000)
    })
    if (!result.ok) return reply({unavailable:result.status},503)
    const raw = await result.json()
    const tags = cleanTags(raw.tags)
    const axes = cleanReadingAxes(raw.axes)
    if (!axes || !Object.keys(tags).length || Object.keys(tags).length>8 ||
        Object.keys(tags).length!==Object.keys(raw.tags).length) return reply({missing:true})
    await db.from('book_annotations').insert({book_key:key,tags,axes,model:raw.model}).throwOnError()
    return reply({tags,axes})
  } catch (err) {
    console.error('Annotation failed',err?.name,err?.code)
    return reply({},503)
  }
})
