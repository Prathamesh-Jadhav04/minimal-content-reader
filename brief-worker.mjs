// Publisher feeds are fixed here. The refresh URL accepts no external URLs or story text.
const feeds = [
  ['News', 'BBC News', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'bbc.com', 'bbc.co.uk'],
  ['News', 'The Times of India', 'https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms', 'timesofindia.indiatimes.com'],
  ['News', 'The Hindu', 'https://www.thehindu.com/news/national/feeder/default.rss', 'thehindu.com'],
  ['News', 'NDTV', 'https://feeds.feedburner.com/ndtvnews-india-news', 'ndtv.com'],
  ['News', 'The Indian Express', 'https://indianexpress.com/section/india/feed/', 'indianexpress.com'],
  ['Science & Tech', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', 'arstechnica.com'],
  ['Anime', 'Anime Corner', 'https://animecorner.me/category/teal/anime-news/feed/', 'animecorner.me'],
  ['Sports', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml', 'bbc.com', 'bbc.co.uk'],
  ['Gaming', 'The Guardian', 'https://www.theguardian.com/games/rss', 'theguardian.com'],
  ['Science & Tech', 'BBC Science', 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', 'bbc.com', 'bbc.co.uk'],
  ['Culture', 'BBC Culture', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', 'bbc.com', 'bbc.co.uk']
];
const storageKey = 'daily-brief-v1.json';
const isoDay = time => new Date(time + 19800000).toISOString().slice(0,10);
function plain(raw) {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]+>/g,' ')
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#39|#\d+|#x[\da-f]+);/gi,(match,key) => {
      const known = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
      if (key in known) return known[key];
      const value = key.startsWith('#x') ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : ' ';
    }).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
}
export function parseFeed(xml, source, now) {
  const [section,publisher,,...domains] = source;
  const records = [];
  for (const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const field = tag => plain(match[1].match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>','i'))?.[1] || '');
    try {
      const link = new URL(field('feedburner:origLink') || field('link'));
      const time = Date.parse(field('pubDate'));
      const title = field('title');
      if (link.protocol !== 'https:' || !domains.some(d => link.hostname === d || link.hostname.endsWith('.'+d))) continue;
      if (!title || !Number.isFinite(time) || time > now || time < now-7*86400000) continue;
      const words = field('description').split(/\s+/).slice(0,22);
      records.push({section,publisher,title,url:link.href,published:new Date(time).toISOString(),summary:words.join(' ').replace(/\s*(Continue reading\.\.\.)$/,'')});
    } catch { continue; }
  }
  return records.sort((a,b)=>b.published.localeCompare(a.published)).slice(0,section === 'Anime' ? 20 : 5);
}
function storyKey(story) {
  const link = new URL(story.url);
  link.hash = '';
  for (const name of [...link.searchParams.keys()]) {
    if (/^(utm_|at_medium$|at_campaign$)/i.test(name)) link.searchParams.delete(name);
  }
  return link.href;
}
function mergeStories(items) {
  const grouped = new Map();
  for (const item of items) {
    const key = storyKey(item);
    const previous = grouped.get(key);
    const tags = Array.isArray(item.sections) ? item.sections.filter(tag => typeof tag === 'string') : [];
    const sections = [...new Set([...(previous?.sections || []), item.section, ...tags])];
    const latest = previous && Date.parse(previous.published) >= Date.parse(item.published) ? previous : item;
    grouped.set(key,{...latest,sections});
  }
  return [...grouped.values()];
}
async function update(bucket, prior) {
  const now = Date.now();
  const batches = await Promise.all(feeds.map(async source => {
    const started = Date.now();
    let items = [];
    let status = 'fail';
    try {
      const reply = await fetch(source[2],{signal:AbortSignal.timeout(9000)});
      if (reply.ok) {
        const xml = await reply.text();
        if (/<(?:rss|rdf:RDF)\b/i.test(xml) && /<channel\b/i.test(xml)) {
          items = parseFeed(xml,source,now);
          status = 'ok';
        }
      }
    } catch { /* Report this feed and finish checking the others. */ }
    const finished = Date.now();
    return {items,health:{publisher:source[1],section:source[0],status,count:items.length,
      checkedAt:new Date(finished).toISOString(),durationMs:finished-started}};
  }));
  const fresh = batches.flatMap(batch => batch.items);
  const health = {checkedAt:new Date(Date.now()).toISOString(),feeds:batches.map(batch => batch.health)};
  if (!fresh.length) {
    const snapshot = {...(prior || {schema:4,edition:null,updated:null,stories:[]}),health};
    await bucket.put(storageKey,JSON.stringify(snapshot));
    return {snapshot,refreshed:false};
  }
  const recent = [...fresh,...(prior?.stories || [])].filter(item => Date.parse(item.published) >= now-7*86400000);
  const stories = mergeStories(recent).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,100);
  const snapshot = {schema:4,edition:isoDay(now),updated:new Date(now).toISOString(),stories:stories.map(item=>({...item,tags:topicsFor(item)})),health};
  await bucket.put(storageKey,JSON.stringify(snapshot));
  return {snapshot,refreshed:true};
}
const cooldownMs = 10 * 60 * 1000;
const cooldownKey = 'brief-refresh-start.json';

async function claimRefresh(bucket, now, lastUpdated) {
  const marker = await bucket.get(cooldownKey);
  const started = marker ? Number(await marker.text()) : 0;
  const remaining = Math.max(started, Date.parse(lastUpdated) || 0) + cooldownMs - now;
  if (remaining > 0) return Math.ceil(remaining / 1000);

  const onlyIf = new Headers(marker ? {'If-Match':marker.httpEtag} : {'If-None-Match':'*'});
  const claimed = await bucket.put(cooldownKey,String(now),{onlyIf});
  return claimed ? 0 : cooldownMs / 1000;
}

async function digest(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
}

async function authorized(request, token) {
  const supplied = request.headers.get('X-Refresh-Token');
  if (!supplied || !token) return false;
  const [a,b] = await Promise.all([digest(supplied),digest(token)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

async function briefResponse(request, brief) {
  const body = JSON.stringify(brief || {stories:[],updated:null});
  const hash = await digest(body);
  const etag = '"' + Array.from(hash,byte => byte.toString(16).padStart(2,'0')).join('') + '"';
  const headers = {'cache-control':'no-cache',etag};
  const condition = request.headers.get('If-None-Match') || '';
  const tags = condition.match(/(?:W\/)?"[^"]*"/g) || [];
  if (condition.trim() === '*' || tags.some(tag => tag.replace(/^W\//,'') === etag)) {
    return new Response(null,{status:304,headers});
  }
  return new Response(body,{headers:{...headers,'content-type':'application/json'}});
}
export default {async fetch(request,env) {
  const path = new URL(request.url).pathname;
  if (path === '/api/ai') return assist(request,env,storageKey);
  const asset = PWA_ASSETS[path];
  if (asset) {
    const bytes = Uint8Array.from(atob(asset.data), char => char.charCodeAt(0));
    return new Response(bytes,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
  if (path === '/' || path === '/index.html') return new Response(READER_HTML,{headers:{'content-type':'text/html; charset=utf-8'}});
  if (path !== '/api/brief' && path !== '/api/brief/refresh' && path !== '/api/health') return new Response('Not found',{status:404});
  const refresh = path.endsWith('/refresh');
  if (request.method !== (refresh?'POST':'GET')) return new Response('Method not allowed',{status:405});
  const opts = {headers:{'cache-control':'no-store'}};
  if (refresh && !await authorized(request,env.REFRESH_TOKEN)) {
    return Response.json({error:'Unauthorized'},{...opts,status:401});
  }
  const saved = await env.BUCKET.get(storageKey);
  let brief = saved ? await saved.json() : null;
  if (brief?.stories) brief.stories = brief.stories.map(item=>({...item,tags:topicsFor(item)}));
  const now = Date.now();
  if (path === '/api/health') {
    const health = brief?.health;
    const results = health?.feeds || [];
    const usable = results.some(feed => feed.count > 0);
    const stale = !brief?.updated || now - Date.parse(brief.updated) >= 86400000;
    const status = !health ? 'unknown' : !usable ? 'unavailable'
      : stale || results.some(feed => feed.status === 'fail') ? 'degraded' : 'ok';
    return Response.json({status,updated:brief?.updated || null,stale,checkedAt:health?.checkedAt || null,feeds:results},
      {...opts,status:usable ? 200 : 503});
  }
  const due = !brief?.updated || brief.schema !== 4 || (brief.edition !== isoDay(now) && new Date(now+19800000).getUTCHours()>=7);
  if (refresh || due) {
    const wait = await claimRefresh(env.BUCKET,now,brief?.updated);
    if (wait) {
      if (!refresh) return briefResponse(request,brief);
      return Response.json({error:'Refresh cooldown active'},{
        status:429,headers:{...opts.headers,'retry-after':String(wait)}
      });
    }
    const {snapshot,refreshed} = await update(env.BUCKET,brief);
    if (!refreshed && refresh) return Response.json({error:'No usable publisher updates'}, {...opts,status:503});
    brief = snapshot;
  }
  return refresh ? Response.json(brief,opts) : briefResponse(request,brief);
}};
