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
    try {
      const reply = await fetch(source[2],{signal:AbortSignal.timeout(9000)});
      if (!reply.ok) return [];
      return parseFeed(await reply.text(),source,now);
    } catch { return []; }
  }));
  const fresh = batches.flat();
  if (!fresh.length) return null;
  const recent = [...fresh,...(prior?.stories || [])].filter(item => Date.parse(item.published) >= now-7*86400000);
  const stories = mergeStories(recent).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,100);
  const snapshot = {schema:4,edition:isoDay(now),updated:new Date(now).toISOString(),stories};
  await bucket.put(storageKey,JSON.stringify(snapshot));
  return snapshot;
}
export default {async fetch(request,env) {
  const path = new URL(request.url).pathname;
  const asset = PWA_ASSETS[path];
  if (asset) {
    const bytes = Uint8Array.from(atob(asset.data), char => char.charCodeAt(0));
    return new Response(bytes,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
  if (path === '/' || path === '/index.html') return new Response(READER_HTML,{headers:{'content-type':'text/html; charset=utf-8'}});
  if (path !== '/api/brief' && path !== '/api/brief/refresh') return new Response('Not found',{status:404});
  const refresh = path.endsWith('/refresh');
  if (request.method !== (refresh?'POST':'GET')) return new Response('Method not allowed',{status:405});
  const opts = {headers:{'cache-control':'no-store'}};
  const saved = await env.BUCKET.get(storageKey);
  let brief = saved ? await saved.json() : null;
  const now = Date.now();
  const due = !brief || brief.schema !== 4 || (brief.edition !== isoDay(now) && new Date(now+19800000).getUTCHours()>=7);
  if (refresh || due) {
    const replacement = await update(env.BUCKET,brief);
    if (!replacement && refresh) return Response.json({error:'No usable publisher updates'}, {...opts,status:503});
    brief = replacement || brief;
  }
  return Response.json(brief || {stories:[],updated:null},opts);
}};
