import {jwtVerify,createRemoteJWKSet} from 'npm:jose@6.1.3'
import { createClient } from 'npm:@supabase/supabase-js@2.117.3'
import { normalizeTitle, normalizeAuthorName } from '../../../src/data/reading-rankings.js'
import { cleanTags } from '../../../src/data/book-themes.js'
import { cleanReadingAxes } from '../../../src/data/reading-axes.js'

const jwks=createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'))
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
    const {title,author,action,token,result}=await req.json()
    if(action){
      const identity=req.headers.get('x-worker-identity')
      if(!identity) return reply({},403)
      const {payload}=await jwtVerify(identity,jwks,{issuer:'https://token.actions.githubusercontent.com',audience:'bookuniverse-annotations',algorithms:['RS256']})
      if(payload.repository_id!=='1313026407' || payload.workflow_ref!=='dragonvasya/bookuniverse_mobile/.github/workflows/annotations.yml@refs/heads/main' ||
        payload.ref!=='refs/heads/main' || !['schedule','workflow_dispatch','push'].includes(String(payload.event_name))) return reply({},403)
      if(action==='next'){
        const {data}=await db.from('book_annotation_jobs').select('token,title,author,attempts')
          .not('title','is',null).eq('status','queued').lte('available_at',new Date().toISOString())
          .order('created_at').limit(4).throwOnError()
        return reply(data)
      }
      if(action!=='save') return reply({},400)
      const {data:job}=await db.from('book_annotation_jobs').select('book_key,attempts').eq('token',token).eq('status','queued').single().throwOnError()
      const attempts=job.attempts+1
      let status=result?.missing?'missing':attempts>=4?'failed':'queued'
      if(result?.tags){
        const tags=cleanTags(result.tags),axes=cleanReadingAxes(result.axes)
        if(!axes || !Object.keys(tags).length || Object.keys(tags).length>12 ||
           Object.keys(tags).length!==Object.keys(result.tags).length) return reply({},422)
        await db.from('book_annotations').upsert({book_key:job.book_key,tags,axes,model:'Qwen3-4B-Instruct-2507',created_at:new Date().toISOString()}).throwOnError()
        status='done'
      }
      await db.from('book_annotation_jobs').update({status,attempts,available_at:new Date(Date.now()+600000).toISOString()}).eq('token',token).throwOnError()
      return reply({status})
    }
    if(typeof title!=='string'||typeof author!=='string'||title.length>220||author.length>130||
       !normalizeTitle(title)||!/\p{L}{3}/u.test(author)||/[|\n\r]/.test(title+author)) return reply({},400)
    const key=JSON.stringify([normalizeTitle(title),normalizeTitle(normalizeAuthorName(author))])
    const {data:cached}=await db.from('book_annotations').select('tags,axes,model').eq('book_key',key).maybeSingle().throwOnError()
    if(cached && !cached.model.startsWith('Xenova/')) return reply({tags:cached.tags,axes:cached.axes})
    const {data:state}=await db.rpc('enqueue_book_annotation',{p_key:key,p_title:title,p_author:author}).throwOnError()
    if(state==='queued') return reply({pending:true},202)
    return reply({missing:true})
  } catch (err) {
    console.error('Annotation failed',err?.name,err?.code)
    return reply({},503)
  }
})
