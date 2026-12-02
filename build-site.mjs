import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';

const html = readFileSync('index.html','utf8');
const worker = readFileSync('brief-worker.mjs','utf8');
const assetTypes = {
  'sw.js':'application/javascript',
  'manifest.json':'application/manifest+json',
  'icon-192.png':'image/png',
  'icon-512.png':'image/png',
  'icon-maskable.png':'image/png'
};
const assets = Object.fromEntries(Object.entries(assetTypes).map(([file,type]) => [
  '/'+file, {type, data:readFileSync(file).toString('base64')}
]));
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',
  'const READER_HTML = '+JSON.stringify(html)+';\nconst PWA_ASSETS = '+JSON.stringify(assets)+';\n'+worker);
