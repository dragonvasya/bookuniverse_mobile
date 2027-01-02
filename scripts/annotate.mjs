import {appendFileSync} from 'node:fs';
import { DEFAULT_SUPABASE_URL as url, DEFAULT_SUPABASE_ANON_KEY as key } from '../src/services/catalog-config.js';
import { analyze } from '../server/literary-analysis.js';
import { description } from '../server/description.js';

async function queue(body) {
    const identity = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
    identity.searchParams.set('audience','bookuniverse-annotations');
    const r=await fetch(identity,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
    if(!r.ok) throw Error('Identity '+r.status);
    const jwt=(await r.json()).value;
    const response=await fetch(url+'/functions/v1/book-annotation',{
        method:'POST',redirect:'error',headers:{apikey:key,Authorization:'Bearer '+key,
            'Content-Type':'application/json','x-worker-identity':jwt},body:JSON.stringify(body)
    });
    if(!response.ok) throw Error('Queue '+response.status);
    return response.json();
}
const jobs=await queue({action:'next'});
if(process.argv[2]==='check'){
    appendFileSync(process.env.GITHUB_OUTPUT,'ready='+Boolean(jobs.length)+'\n');
} else {
    for(const {token,title,author} of jobs){
        let result={error:true};
        try {
            const synopsis=await description({title,author});
            if (synopsis) result=await analyze({title,author},synopsis);
            else console.warn('No matching description');
        } catch { console.warn('Description or generation failed'); }
        const {status}=await queue({action:'save',token,result});
        console.log('Job status',status);
        if(status==='queued'||status==='failed') process.exitCode=1;
    }
}
