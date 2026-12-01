import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const html = readFileSync('index.html','utf8');
const worker = readFileSync('brief-worker.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const READER_HTML = '+JSON.stringify(html)+';\n'+worker);
