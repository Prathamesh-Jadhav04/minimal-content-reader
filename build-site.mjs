import {buildSync} from 'esbuild';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {buildEssays} from './essay-build.mjs';

function bundle(entry, format) {
  return buildSync({
    entryPoints:[entry], bundle:true, format, target:'es2022', write:false
  }).outputFiles[0].text;
}

const styles = readFileSync('src/reader.css', 'utf8');
const {html, essayText} = buildEssays(bundle('src/main.js', 'iife'), styles);
const assetTypes = {
  'feed.xml':'application/atom+xml; charset=utf-8',
  'sw.js':'application/javascript',
  'manifest.json':'application/manifest+json',
  'icon-192.png':'image/png',
  'icon-512.png':'image/png',
  'icon-maskable.png':'image/png'
};
const assets = Object.fromEntries(Object.entries(assetTypes).map(([file,type]) => [
  '/'+file, {type, data:readFileSync(file).toString('base64')}
]));
mkdirSync('dist/server', {recursive:true});
const bindings = {ESSAY_TEXT:essayText, READER_HTML:html, PWA_ASSETS:assets};
const prelude = Object.entries(bindings).map(([key,value]) => 'const '+key+' = '+JSON.stringify(value)+';');
writeFileSync('dist/server/index.js', [...prelude, bundle('brief-worker.mjs', 'esm')].join('\n'));
