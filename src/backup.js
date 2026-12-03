import {validNewsStory} from './stories.js';

export function validLabels(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(entry => entry && typeof entry.folder === 'string' &&
      Array.isArray(entry.tags) && entry.tags.every(tag => typeof tag === 'string'));
}

export function validBackup(file, {articleIds, sectionNames, sourceDomains, settings, passages, blockCounts}) {
  if (file?.format !== 'minimal-reader' || file.schema !== 1 || !file.data) return false;
  const data = file.data;
  const habit = data.readingHabit;
  if (habit !== undefined && (!habit || ![habit.week,habit.total,habit.ms].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Array.isArray(habit.ids) || !habit.ids.every(id => articleIds.includes(id)))) return false;
  if (!validLabels(data.bookmarkLabels)) return false;
  if (!Array.isArray(data.hiddenSections) || !data.hiddenSections.every(x => sectionNames.includes(x))) return false;
  if (!Array.isArray(data.mutedSources) || !data.mutedSources.every(x => Object.hasOwn(sourceDomains,x))) return false;
  if (!Array.isArray(data.newsRead) || !data.newsRead.every(key => typeof key === 'string')) return false;
  if (!Array.isArray(data.newsBookmarks) || !data.newsBookmarks.every(validNewsStory)) return false;
  for (const key of ['bookmarks','read','visits']) {
    if (!Array.isArray(data[key]) || !data[key].every(id => articleIds.includes(id))) return false;
  }
  if (!['system','light','dark','sepia','contrast'].includes(data.theme)) return false;
  if (!settings.every(({key,values}) => Number.isInteger(data[key]) && data[key]>=0 && data[key]<values.length)) return false;
  if (!data.highlights || typeof data.highlights !== 'object' || Array.isArray(data.highlights)) return false;
  if (!Object.entries(data.highlights).every(([key,note]) => passages.has(key) && typeof note === 'string' && note.length <= 1000)) return false;
  return articleIds.every(id => {
    const position = data['position:' + id];
    const count = blockCounts.get(id);
    return position && Number.isInteger(position.block) && position.block >= -1 && position.block < count
      && Number.isFinite(position.fraction) && position.fraction >= 0 && position.fraction <= 1
      && Number.isFinite(position.offset) && position.offset >= 0;
  });
}
