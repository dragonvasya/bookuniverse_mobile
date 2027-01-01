import { env, pipeline } from '@huggingface/transformers';
import { tmpdir } from 'node:os';

export const model = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const revision = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
env.cacheDir = tmpdir() + '/book-model';
env.allowLocalModels = false;
let encoder;
export async function vectors(texts) {
    encoder ??= pipeline('feature-extraction', model, { revision, dtype:'q8',
        session_options:{intraOpNumThreads:2,interOpNumThreads:1} }).catch(error => {
        encoder = null;
        throw error;
    });
    const embed = await encoder;
    return (await embed(texts, {pooling:'mean',normalize:true})).tolist();
}
