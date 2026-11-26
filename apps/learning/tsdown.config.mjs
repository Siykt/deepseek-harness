/** Two standalone resources; neither needs a writable package installation. */
import { resolve } from 'node:path';
import { defineConfig } from 'tsdown';
export default defineConfig(Object.entries({plugin:'apps/learning/plugin.mjs',bootstrap:'apps/learning/packaged-bootstrap.mjs'}).map(([name,path])=>({
 entry:{[name]:resolve(import.meta.dirname,'../..',path)},outDir:resolve(import.meta.dirname,'../desktop/lib/learning'),format:['esm'],platform:'node',target:'es2024',
 dts:false,clean:false,outputOptions:{codeSplitting:false,entryFileNames:'[name].mjs'},
 deps:{alwaysBundle:['@deepseek-ai/schemastery']},
})));
