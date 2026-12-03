export function validNewsStory(story) {
  if (!story || !['url','title','summary','publisher','section','published'].every(key => typeof story[key] === 'string')) return false;
  try {
    const link = new URL(story.url);
    return link.protocol === 'https:' && !link.username && !link.password && !!story.title.trim()
      && !!story.publisher.trim() && Number.isFinite(Date.parse(story.published));
  } catch { return false; }
}
export function storyKey(story) {
  const link = new URL(story.url);
  link.hash = '';
  for (const name of [...link.searchParams.keys()]) {
    if (/^(utm_|at_medium$|at_campaign$)/i.test(name)) link.searchParams.delete(name);
  }
  return link.href;
}
export function mergeStories(items) {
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
