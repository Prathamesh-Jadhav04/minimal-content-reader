import {readdirSync,readFileSync,writeFileSync} from 'node:fs';

const base = 'https://prathu-minimal-reader.juicyguild1.chatgpt.site/';
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function readEssay(file) {
  const id = file.slice(0,-3);
  const raw = readFileSync('content/'+file,'utf8').replaceAll('\r\n','\n');
  const header = /^---\n([\s\S]+?)\n---\n([\s\S]*)$/.exec(raw);
  if (!header || !/^[a-z0-9-]+$/.test(id)) throw Error('Invalid essay: '+file);
  const meta = Object.fromEntries(header[1].split('\n').map(line => {
    const match = /^(\w+): (.+)$/.exec(line);
    if (!match) throw Error('Invalid metadata: '+file);
    return [match[1],match[2].trim()];
  }));
  for (const field of ['title','topic','art','updated']) if (!meta[field]) throw Error('Missing '+field+' in '+file);
  const updated = new Date(meta.updated).toISOString();
  const blocks = header[2].trim().split(/\n\s*\n/).filter(Boolean);
  if (!blocks.length) throw Error('Empty essay: '+file);
  let words = 0;
  const prose = blocks.map(block => {
    const heading = /^##\s+/.test(block);
    const text = block.replace(/^##\s+/,'').replace(/\s+/g,' ').trim();
    words += (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || []).length;
    const tag = heading ? 'h2' : 'p';
    return '<'+tag+'>'+escape(text)+'</'+tag+'>';
  }).join('\n');
  return {...meta,id,updated,prose,text:blocks.map(block => block.replace(/^##\s+/,'').replace(/\s+/g,' ').trim()).join(' '),minutes:Math.max(1,Math.ceil(words/200)),order:Number(meta.order || 0)};
}
export function buildEssays(bundle, styles) {
  const essays = readdirSync('content').filter(name=>name.endsWith('.md')).map(readEssay)
    .sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id));
  if (!essays.length) throw Error('No essays in content/');
  const cards = [], articles = [], entries = [];
  for (const essay of essays) {
    const {id,prose,updated} = essay;
    const title = escape(essay.title), topic = escape(essay.topic), label = escape(essay.label || essay.topic);
    const time = essay.minutes+' min read';
    const picture = '<div class="picture"><svg class="artwork" viewBox="0 0 300 180" aria-hidden="true"><use href="#drawing-'+escape(essay.art)+'"/></svg></div>';
    cards.push(`<div class="card" data-topic="${topic}" data-id="${id}"><a href="#${id}">${picture}<div class="cardtext"><small>${label}</small><h2>${title}</h2><span class="time">${time}</span></div></a></div>`);
    articles.push(`<article class="reader" id="${id}" tabindex="-1"><div class="toolbar"><a class="back" href="#feed">← Back</a></div><h1>${title}</h1><p class="byline">${label} · ${time}</p>${picture}<div class="prose">${prose}</div><a class="end" href="#feed">← Reading room</a></article>`);
    const url = base+'#'+id;
    entries.push({updated,xml:`<entry><id>${url}</id><title>${title}</title><updated>${updated}</updated><link href="${url}"/><category term="${label}"/><content type="html">${escape(prose)}</content></entry>`});
  }
  entries.sort((a,b)=>b.updated.localeCompare(a.updated));
  const feed = `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${base}feed.xml</id><title>Minimal Reader essays</title><author><name>Minimal Reader</name></author><updated>${entries[0].updated}</updated><link rel="self" href="${base}feed.xml"/><link href="${base}"/>${entries.map(entry=>entry.xml).join('\n')}</feed>\n`;
  const html = readFileSync('src/reader.html','utf8')
    .replace('/* READER_STYLES */', () => styles)
    .replace('/* READER_BUNDLE */', () => bundle).replace('<!-- ESSAY_CARDS -->',()=>cards.join('\n')).replace('<!-- ESSAY_ARTICLES -->',()=>articles.join('\n'));
  writeFileSync('feed.xml',feed);
  writeFileSync('index.html',html);
  return {html,essayText:Object.fromEntries(essays.map(e=>[e.id,e.text]))};
}
