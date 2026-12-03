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
