import {listen, stopNarration, canNarrate} from './narration.js';
import {settings, textSizes} from './typography.js';
import {loadValue, storeValue} from './storage.js';
import {validBackup, validLabels} from './backup.js';
import {validNewsStory, storyKey, mergeStories} from './stories.js';

const feed = document.getElementById('feed');
document.body.classList.add('interactive');
history.scrollRestoration = 'manual';

function showPage() {
  const current = document.getElementById(location.hash.slice(1));
  const reading = current?.classList.contains('reader') || false;
  if (activeReader !== current) stopNarration();
  pauseReading();
  activeReader = null;
  feed.hidden = reading;
  for (const article of document.querySelectorAll('.reader')) {
    article.classList.toggle('active', reading && article === current);
  }
  if (reading) {
    document.title = current.querySelector('h1').textContent + ' · Minimal Reader';
    current.focus({preventScroll: true});
    resumePosition(current);
    startReading();
    updateMeter();
    return;
  }
  updateMeter();
  renderHabit();
  document.title = 'Minimal Content Reader';
  const state = history.state || {};
  const previousLink = [...feed.querySelectorAll('a')].find(link => link.hash === state.article);
  previousLink?.focus({preventScroll: true});
  window.scrollTo(0, state.feedY || 0);
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.classList.contains('skip-link')) {
    event.preventDefault();
    const heading = (activeReader || feed).querySelector('h1');
    heading.tabIndex = -1;
    heading.focus();
    heading.scrollIntoView({block:'start'});
    return;
  }
  rememberPosition();
  event.preventDefault();
  if (link.hash === '#feed') {
    if (history.state?.fromFeed) {
      history.back();
      return;
    }
    history.replaceState({}, '', '#feed');
  } else if (activeReader) {
    history.replaceState(history.state, '', link.hash);
  } else {
    history.replaceState({feedY: window.scrollY, article: link.hash}, '');
    history.pushState({fromFeed: true}, '', link.hash);
  }
  showPage();
});

window.addEventListener('popstate', showPage);
window.addEventListener('load', showPage);

let filter = 'All';
let savedKind = 'News';
const essayText = new Map([...document.querySelectorAll('.reader')].map(article =>
  [article.id, article.querySelector('.prose').textContent.toLowerCase()]));
const search = feed.querySelector('input');
function applyFilter() {
  const query = search.value.trim().toLowerCase();
  const hideEssays = (filter === 'Saved' && savedKind === 'News') || filter === 'Anime';
  document.getElementById('saved-kinds').hidden = filter !== 'Saved';
  feed.querySelector('.cards').hidden = hideEssays;
  feed.querySelector('.collection-title').hidden = hideEssays;
  let count = 0;
  for (const card of feed.querySelectorAll('.card')) {
    const matches = (filter === 'Saved' || !hiddenSections.has(card.dataset.topic)) && (filter === 'All' || (filter === 'Unread' && !readIds.has(card.dataset.id)) || card.dataset.topic === filter || (filter === 'Saved' && saved.has(card.dataset.id))) && (card.textContent.toLowerCase().includes(query) || essayText.get(card.dataset.id)?.includes(query));
    const organize = card.querySelector('.organize-item');
    if (organize) organize.hidden = filter !== 'Saved';
    card.hidden = !matches || (filter === 'Saved' && !matchesLibrary(card.dataset.id));
    if (!card.hidden) count++;
  }
  const empty = feed.querySelector('.noresults');
  empty.textContent = filter === 'Saved' && !saved.size ? 'Your saved list is empty. Tap the bookmark on any essay to keep it here.' : 'No matching essays.';
  empty.hidden = count > 0 || hideEssays;
  if (document.body.dataset.editionReady) { renderBrief(); renderHabit(); }
}
feed.querySelector('.tabs').addEventListener('click', event => {
  if (!event.target.dataset.filter) return;
  filter = event.target.dataset.filter;
  const url = new URL(location.href);
  if (filter === 'All') url.searchParams.delete('topic');
  else url.searchParams.set('topic', filter);
  history.pushState({}, '', url);
  for (const button of feed.querySelectorAll('[data-filter]')) {
    button.setAttribute('aria-pressed', button.dataset.filter === filter);
  }
  applyFilter();
});
search.addEventListener('input', applyFilter);
document.getElementById('saved-kinds').addEventListener('click', event => {
  if (!event.target.dataset.kind) return;
  savedKind = event.target.dataset.kind;
  for (const button of event.currentTarget.querySelectorAll('[data-kind]')) {
    button.setAttribute('aria-pressed', button.dataset.kind === savedKind);
  }
  applyFilter();
});
const sourceDomains = {
  BBC:['bbc.co.uk','bbc.com'], Guardian:['theguardian.com'], TOI:['timesofindia.indiatimes.com'],
  'The Hindu':['thehindu.com'], NDTV:['ndtv.com'], 'Indian Express':['indianexpress.com'],
  'Ars Technica':['arstechnica.com'], 'Anime Corner':['animecorner.me']
};
const sectionNames = [...feed.querySelectorAll('[data-filter]')].map(b=>b.dataset.filter)
  .filter(name => !['All','Saved','Unread'].includes(name));
function preferenceSet(key, choices) {
  const value = loadValue(key,[]);
  return new Set(Array.isArray(value) ? value.filter(item => choices.includes(item)) : []);
}
const hiddenSections = preferenceSet('hiddenSections',sectionNames);
const mutedSources = preferenceSet('mutedSources',Object.keys(sourceDomains));
function publisherGroup(story) {
  const host = new URL(story.url).hostname;
  return Object.keys(sourceDomains).find(name => sourceDomains[name].some(domain => host === domain || host.endsWith('.'+domain)));
}
function visibleStory(story) {
  return !mutedSources.has(publisherGroup(story)) && story.sections.some(name => !hiddenSections.has(name));
}
const storedRead = loadValue('read', []);
const readIds = new Set(Array.isArray(storedRead) ? storedRead : []);
for (const card of feed.querySelectorAll('.card')) {
  const id = card.dataset.id;
  const article = document.getElementById(id);
  const control = document.createElement('button');
  control.className = 'end read-toggle';
  const badge = document.createElement('small');
  badge.textContent = ' · Read';
  card.querySelector('.time').append(badge);
  article.querySelector('.end').before(control);
  function refreshStatus() {
    const done = readIds.has(id);
    control.textContent = done ? 'Mark as unread' : 'Mark as read';
    badge.hidden = !done;
  }
  control.addEventListener('click', () => {
    if (readIds.has(id)) readIds.delete(id);
    else { readIds.add(id); recordCompletion(id); }
    storeValue('read', [...readIds]);
    refreshStatus();
    refreshContinue();
    applyFilter();
  });
  refreshStatus();
}
const folderChoice = document.getElementById('folder-filter');
const tagChoice = document.getElementById('tag-filter');
const organizer = document.getElementById('organizer');
const folderField = document.getElementById('folder-name');
const tagsField = document.getElementById('tag-names');
const storedLabels = loadValue('bookmarkLabels',{});
const labels = new Map(validLabels(storedLabels) ? Object.entries(storedLabels) : []);
function matchesLibrary(key) {
  const entry = labels.get(key);
  return (!folderChoice.value || entry?.folder === folderChoice.value) &&
    (!tagChoice.value || entry?.tags.includes(tagChoice.value));
}
function updateChoices() {
  const entries = [...labels.values()];
  for (const [select, values, title] of [
    [folderChoice,entries.map(entry => entry.folder),'All folders'],
    [tagChoice,entries.flatMap(entry => entry.tags),'All tags']
  ]) {
    const current = select.value;
    select.replaceChildren(new Option(title,''));
    for (const name of [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b))) {
      select.add(new Option(name,name,false,name === current));
    }
  }
}
function persistLabels() {
  storeValue('bookmarkLabels',Object.fromEntries(labels));
  updateChoices();
}
function organizeButton(key,title) {
  const button = document.createElement('button');
  button.className = 'end organize-item';
  button.textContent = 'Organize';
  button.setAttribute('aria-label','Organize '+title);
  button.onclick = () => {
    const entry = labels.get(key);
    organizer.dataset.key = key;
    document.getElementById('organize-title').textContent = title;
    folderField.value = entry?.folder || '';
    tagsField.value = entry?.tags.join(', ') || '';
    organizer.showModal();
  };
  return button;
}
organizer.querySelector('form').onsubmit = event => {
  event.preventDefault();
  const key = organizer.dataset.key;
  const folder = folderField.value.trim();
  const tags = [...new Set(tagsField.value.split(',').map(tag => tag.trim()).filter(Boolean))];
  if (folder || tags.length) labels.set(key,{folder,tags});
  else labels.delete(key);
  persistLabels();
  organizer.close();
  applyFilter();
};
document.getElementById('cancel-organize').onclick = () => organizer.close();
folderChoice.onchange = tagChoice.onchange = applyFilter;
updateChoices();

const storedIds = loadValue('bookmarks', []);
const saved = new Set(Array.isArray(storedIds) ? storedIds : []);
function bookmarkButton(id) {
  const button = document.createElement('button');
  button.className = 'save';
  button.dataset.save = id;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';
  button.addEventListener('click', () => {
    if (saved.has(id)) { saved.delete(id); if (labels.delete(id)) persistLabels(); }
    else saved.add(id);
    storeValue('bookmarks', [...saved]);
    refreshBookmarks();
    showFeedback((saved.has(id) ? 'Bookmark saved: ' : 'Bookmark removed: ')+document.getElementById(id).querySelector('h1').textContent);
    if (button.closest('[hidden]')) feed.querySelector('[data-filter="Saved"]').focus();
  });
  return button;
}
function refreshBookmarks() {
  for (const button of document.querySelectorAll('[data-save]')) {
    const id = button.dataset.save;
    const selected = saved.has(id);
    button.classList.toggle('pressed', selected);
    button.setAttribute('aria-pressed', selected);
    const title = document.getElementById(id).querySelector('h1').textContent;
    button.setAttribute('aria-label', (selected ? 'Remove bookmark: ' : 'Bookmark: ') + title);
  }
  applyFilter();
}
for (const card of feed.querySelectorAll('.card')) {
  const id = card.dataset.id;
  card.append(bookmarkButton(id),organizeButton(id,card.querySelector('h2').textContent));
  document.getElementById(id).querySelector('.toolbar').append(bookmarkButton(id));
}
refreshBookmarks();
const comfort = document.getElementById('comfort');
const selected = {};
function applyComfort() {
  const style = document.documentElement.style;
  style.setProperty('--reading-family',settings[0].values[selected.fontFamily]);
  style.setProperty('--read-size',textSizes[selected.textSize]+'px');
  style.setProperty('--leading',settings[2].values[selected.lineHeight]);
  style.setProperty('--measure',settings[3].values[selected.lineWidth]+'ch');
  style.setProperty('--measure-percent',[80,92,100][selected.lineWidth]+'%');
}
for (const setting of settings) {
  const stored = loadValue(setting.key,setting.initial);
  selected[setting.key] = Number.isInteger(stored) && stored >= 0 && stored < setting.values.length ? stored : setting.initial;
  const field = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = setting.label;
  field.append(legend);
  setting.labels.forEach((name,i) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = setting.key;
    input.checked = i === selected[setting.key];
    input.onchange = () => {
      selected[setting.key] = i;
      storeValue(setting.key,i);
      applyComfort();
    };
    const caption = document.createElement('span');
    caption.textContent = name;
    label.append(input,caption);
    field.append(label);
  });
  document.getElementById('comfort-fields').append(field);
}
for (const toolbar of document.querySelectorAll('.toolbar')) {
  const open = document.createElement('button');
  open.textContent = 'Aa';
  open.setAttribute('aria-label','Aa · Reading comfort');
  open.setAttribute('aria-haspopup','dialog');
  open.onclick = () => comfort.showModal();
  toolbar.insertBefore(open,toolbar.querySelector('.save'));
}
applyComfort();
// Store the nearest text block and how far through it the reading line sits.
let activeReader = null;
const readingLine = 64;
function rememberPosition() {
  if (!activeReader) return;
  const blocks = [...activeReader.querySelector('.prose').children];
  let block = -1;
  let fraction = 0;
  blocks.forEach((node, index) => {
    const box = node.getBoundingClientRect();
    if (box.top <= readingLine) {
      block = index;
      fraction = Math.min(1, (readingLine - box.top) / Math.max(1, box.height));
    }
  });
  storeValue('position:' + activeReader.id, {block, fraction, offset: window.scrollY});
}
function resumePosition(article) {
  activeReader = article;
  recordVisit(article.id);
  const position = loadValue('position:' + article.id, {});
  const element = article.querySelector('.prose').children[position.block];
  const y = element && Number.isFinite(position.fraction)
    ? window.scrollY + element.getBoundingClientRect().top + position.fraction * element.offsetHeight - readingLine
    : Number(position.offset) || 0;
  window.scrollTo(0, y);
}
window.addEventListener('scroll', rememberPosition, {passive: true});
window.addEventListener('pagehide', rememberPosition);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) rememberPosition();
});

const essayCards = [...feed.querySelectorAll('.card[data-id]')];
const surprise = document.getElementById('surprise');
function unreadChoices() {
  return essayCards.filter(card => !readIds.has(card.dataset.id) && !hiddenSections.has(card.dataset.topic));
}
surprise.onclick = () => {
  const choices = unreadChoices();
  const pick = choices[Math.floor(Math.random()*choices.length)];
  pick?.querySelector('a').click();
};
for (const card of essayCards) {
  const peers = essayCards.filter(other => other !== card && other.dataset.topic === card.dataset.topic);
  if (!peers.length) continue;
  const section = document.createElement('section');
  section.className = 'related-reads';
  const heading = document.createElement('h2');
  heading.textContent = 'Related reads';
  const links = document.createElement('ul');
  for (const peer of peers.slice(0,3)) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '#'+peer.dataset.id;
    link.textContent = peer.querySelector('h2').textContent;
    item.append(link);
    links.append(item);
  }
  section.append(heading,links);
  document.getElementById(card.dataset.id).append(section);
}

function weekStart(time) {
  const day = new Date(time);
  day.setHours(0,0,0,0);
  day.setDate(day.getDate()-(day.getDay()+6)%7);
  return day.getTime();
}
function habitFor(now) {
  const stored = loadValue('readingHabit',{});
  const week = weekStart(now);
  return {week,total:stored.total || 0,ms:stored.week === week ? stored.ms : 0,
    ids:stored.week === week ? stored.ids : []};
}
function recordCompletion(id) {
  const habit = habitFor(Date.now());
  if (!habit.ids.includes(id)) habit.ids.push(id);
  storeValue('readingHabit',habit);
}
function duration(ms) {
  const minutes = Math.floor(ms/60000);
  if (!minutes) return ms > 0 ? '<1 min' : '0 min';
  return minutes < 60 ? minutes+' min' : Math.floor(minutes/60)+'h '+minutes%60+'m';
}
function renderHabit() {
  const habit = habitFor(Date.now());
  const count = habit.ids.length;
  document.getElementById('habit-stats').textContent = 'This week · '+count+
    (count === 1 ? ' essay' : ' essays')+' marked as read · '+duration(habit.ms)+' reading · '+duration(habit.total)+' all time';
  surprise.disabled = !unreadChoices().length;
  surprise.textContent = surprise.disabled ? 'No unread essays' : 'Surprise me';
}
let readingSince = null;
function startReading() {
  if (readingSince === null && activeReader && !document.hidden && document.hasFocus()) readingSince = Date.now();
}
function pauseReading() {
  if (readingSince === null) return;
  const now = Date.now();
  const habit = habitFor(now);
  habit.total += Math.max(0,now-readingSince);
  habit.ms += Math.max(0,now-Math.max(readingSince,habit.week));
  readingSince = null;
  storeValue('readingHabit',habit);
}
window.addEventListener('focus',startReading);
window.addEventListener('blur',pauseReading);
window.addEventListener('pagehide',pauseReading);
window.addEventListener('pageshow',startReading);
document.addEventListener('visibilitychange',() => document.hidden ? pauseReading() : startReading());
setInterval(() => { pauseReading(); startReading(); if (!activeReader && !document.hidden) renderHabit(); },15000);
renderHabit();
const continueLink = document.getElementById('continue-link');
const previousVisits = loadValue('visits', []);
const visits = Array.isArray(previousVisits) ? previousVisits : [];
function recordVisit(id) {
  const previous = visits.indexOf(id);
  if (previous >= 0) visits.splice(previous, 1);
  visits.unshift(id);
  storeValue('visits', visits);
  refreshContinue();
}
function refreshContinue() {
  const id = visits.find(id => !readIds.has(id) && document.getElementById(id)?.matches('.reader'));
  continueLink.hidden = !id;
  if (!id) return;
  continueLink.href = '#' + id;
  continueLink.querySelector('strong').textContent = document.getElementById(id).querySelector('h1').textContent;
}
refreshContinue();

const theme = document.querySelector('.theme-options');
const deviceTheme = matchMedia('(prefers-color-scheme: dark)');
const preference = loadValue('theme', 'dark');
let selectedTheme = ['light', 'dark', 'sepia', 'contrast', 'system'].includes(preference) ? preference : 'system';
function applyTheme() {
  document.documentElement.dataset.theme = selectedTheme === 'system'
    ? (deviceTheme.matches ? 'dark' : 'light') : selectedTheme;
  for (const button of theme.querySelectorAll('[data-tone]')) button.setAttribute('aria-pressed',button.dataset.tone === document.documentElement.dataset.theme);
}
theme.addEventListener('click', event => {
  if (!event.target.dataset.tone) return;
  selectedTheme = event.target.dataset.tone;
  storeValue('theme', selectedTheme);
  applyTheme();
});
deviceTheme.addEventListener('change', applyTheme);
applyTheme();

const annotations = new Map();
const passages = new Map();
const storedNotes = loadValue('highlights', {});
function saveNotes() {
  storeValue('highlights', Object.fromEntries(annotations));
}
for (const article of document.querySelectorAll('.reader')) {
  article.querySelectorAll('.prose p').forEach((paragraph, index) => {
    const key = article.id + ':' + index;
    const wrapper = document.createElement('div');
    wrapper.className = 'passage';
    wrapper.tabIndex = -1;
    paragraph.replaceWith(wrapper);
    wrapper.append(paragraph);
    const tools = document.createElement('div');
    tools.className = 'passage-tools';
    const mark = document.createElement('button');
    mark.className = 'note-control';
    const edit = document.createElement('button');
    edit.className = 'note-control';
    const note = document.createElement('textarea');
    note.className = 'note-editor';
    note.placeholder = 'Write a short note…';
    note.setAttribute('aria-label', 'Paragraph note');
    note.maxLength = 1000;
    note.hidden = true;
    passages.set(key, {article, paragraph, wrapper});
    if (typeof storedNotes?.[key] === 'string') annotations.set(key, storedNotes[key]);
    note.value = annotations.get(key) || '';
    const copy = quoteButton(article,paragraph);
    function refresh() {
      const marked = annotations.has(key);
      wrapper.classList.toggle('marked', marked);
      mark.textContent = marked ? 'Remove highlight' : 'Highlight';
      mark.setAttribute('aria-pressed', marked);
      copy.hidden = !marked;
      edit.hidden = !marked;
      edit.textContent = note.hidden ? (note.value ? 'Edit note' : 'Add note') : 'Done';
      edit.setAttribute('aria-expanded', !note.hidden);
    }
    mark.onclick = () => {
      if (annotations.has(key)) {
        if (note.value && !confirm('Remove this highlight and its note?')) return;
        annotations.delete(key);
        note.value = '';
        note.hidden = true;
      } else annotations.set(key, '');
      saveNotes();
      refresh();
    };
    edit.onclick = () => {
      note.hidden = !note.hidden;
      refresh();
      if (!note.hidden) note.focus();
    };
    note.oninput = () => {
      annotations.set(key, note.value);
      saveNotes();
    };
    tools.append(mark, edit, copy);
    wrapper.append(tools, note);
    refresh();
  });
}


function essayLink(article) {
  const url = new URL(location.protocol === 'file:' ? 'https://prathu-minimal-reader.juicyguild1.chatgpt.site/' : location.pathname,location.href);
  url.hash = article.id;
  return url.href;
}
function quoteButton(article,paragraph) {
  const button = document.createElement('button');
  button.className = 'note-control';
  button.textContent = 'Copy as quote';
  button.onclick = async () => {
    const text = '“'+paragraph.textContent.trim()+'”\n'+essayLink(article);
    try {
      await navigator.clipboard.writeText(text);
      showFeedback('Quote copied');
    } catch { window.prompt('Copy this quote',text); }
  };
  return button;
}
const panel = document.getElementById('highlights-panel');
const list = document.getElementById('highlights-list');
const highlightQuery = document.getElementById('highlight-query');
const exportHighlights = document.getElementById('export-highlights');
function markdownLiteral(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/[\\`*_\[\]#!|~]/g,character => '\\'+character);
}
function highlightMarkdown() {
  const lines = ['# My highlights',''];
  const groups = new Map();
  for (const [key,note] of annotations) {
    const {article,paragraph} = passages.get(key);
    if (!groups.has(article)) groups.set(article,[]);
    groups.get(article).push({quote:paragraph.textContent,note});
  }
  for (const [article,entries] of groups) {
    lines.push('## '+markdownLiteral(article.querySelector('h1').textContent),'');
    for (const {quote,note} of entries) {
      lines.push(...markdownLiteral(quote).split(/\r?\n/).map(line => '> '+line),'');
      if (note) lines.push('**Note**','',...markdownLiteral(note).split(/\r?\n/).map(line => '> '+line),'');
    }
  }
  return lines.join('\n');
}
function downloadMarkdown(filename, text) {
  const url = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
exportHighlights.onclick = () => downloadMarkdown('minimal-reader-highlights.md',highlightMarkdown());
document.getElementById('export-saved').onclick = () => {
  const lines = ['# Saved',''];
  function entry(title,url) {
    lines.push('- ['+markdownLiteral(title.replace(/\s+/g,' '))+'](<'+url.replace(/>/g,'%3E')+'>)');
  }
  lines.push('## Essays','');
  for (const id of saved) {
    const article = document.getElementById(id);
    if (article?.matches('.reader')) entry(article.querySelector('h1').textContent,essayLink(article));
  }
  lines.push('','## News','');
  for (const story of newsBookmarks.values()) entry(story.title,story.url);
  downloadMarkdown('minimal-reader-saved.md',lines.join('\n')+'\n');
};

function renderHighlights() {
  const query = highlightQuery.value.trim().toLowerCase();
  exportHighlights.disabled = !annotations.size;
  list.replaceChildren();
  for (const [key, note] of annotations) {
    const {article, paragraph, wrapper} = passages.get(key);
    if (![article.querySelector('h1').textContent,paragraph.textContent,note].some(text => text.toLowerCase().includes(query))) continue;
    const link = document.createElement('a');
    link.className = 'clip';
    link.href = '#' + article.id;
    const title = document.createElement('strong');
    title.textContent = article.querySelector('h1').textContent;
    const quote = document.createElement('q');
    quote.textContent = paragraph.textContent;
    link.append(title, quote);
    if (note) {
      const comment = document.createElement('em');
      comment.textContent = note;
      link.append(comment);
    }
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      panel.close();
      requestAnimationFrame(() => {
        wrapper.scrollIntoView({block:'center'});
        wrapper.focus({preventScroll:true});
      });
    };
    list.append(link,quoteButton(article,paragraph));
  }
  if (!annotations.size) list.textContent = 'Highlight a paragraph in any essay to see it here.';
  else if (!list.children.length) list.textContent = 'No matching highlights.';
}
highlightQuery.oninput = renderHighlights;
document.getElementById('open-highlights').onclick = () => {
  highlightQuery.value = '';
  renderHighlights();
  panel.showModal();
};

const defaultData = {readingHabit:{week:0,total:0,ms:0,ids:[]},bookmarkLabels:{}, hiddenSections:[], mutedSources:[], newsRead:[], newsBookmarks:[], bookmarks:[], read:[], visits:[], theme:'dark', fontFamily:0, lineHeight:1, lineWidth:1, textSize:1, highlights:{}};
const articleIds = [...document.querySelectorAll('.reader')].map(article => article.id);
for (const id of articleIds) defaultData['position:' + id] = {block:-1, fraction:0, offset:0};
const backupStatus = document.getElementById('backup-status');
document.getElementById('export-data').onclick = () => {
  rememberPosition();
  pauseReading();
  startReading();
  const data = {};
  for (const [key, fallback] of Object.entries(defaultData)) data[key] = loadValue(key, fallback);
  const json = JSON.stringify({format:'minimal-reader', schema:1, data}, null, 2);
  const url = URL.createObjectURL(new Blob([json], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'minimal-reader-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  backupStatus.textContent = 'Backup exported.';
};
const picker = document.getElementById('backup-file');
document.getElementById('import-data').onclick = () => picker.click();
picker.onchange = async () => {
  const file = picker.files[0];
  if (!file) return;
  picker.value = '';
  try {
    if (file.size > 16000000) throw Error();
    const backup = JSON.parse(await file.text());
    if (backup?.schema === 1 && backup.data && typeof backup.data === 'object') {
      for (const {key,initial} of settings) if (!(key in backup.data)) backup.data[key] = initial;
      if (!('readingHabit' in backup.data)) backup.data.readingHabit = defaultData.readingHabit;
      if (!('bookmarkLabels' in backup.data)) backup.data.bookmarkLabels = {};
      for (const key of ['hiddenSections','mutedSources']) if (!(key in backup.data)) backup.data[key] = [];
      if (!('newsRead' in backup.data)) backup.data.newsRead = [];
      if (!('newsBookmarks' in backup.data)) backup.data.newsBookmarks = [];
      for (const id of articleIds.filter(id => id.startsWith('edition-'))) {
        const key = 'position:' + id;
        if (!(key in backup.data)) backup.data[key] = defaultData[key];
      }
    }
    const blockCounts = new Map(articleIds.map(id => [id, document.getElementById(id).querySelector('.prose').children.length]));
    if (!validBackup(backup, {articleIds, sectionNames, sourceDomains, settings, passages, blockCounts})) throw Error();
    if (!confirm('Replace reading data in this browser with the selected backup?')) return;
    const previous = new Map();
    try {
      for (const key of Object.keys(defaultData)) {
        const name = 'minimal-reader:' + key;
        previous.set(name, localStorage.getItem(name));
        localStorage.setItem(name, JSON.stringify(backup.data[key]));
      }
    } catch (error) {
      for (const [name, value] of previous) {
        if (value === null) localStorage.removeItem(name);
        else localStorage.setItem(name, value);
      }
      throw error;
    }
    readingSince = null;
    activeReader = null;
    location.reload();
  } catch {
    backupStatus.textContent = 'Restore failed. Choose a valid Minimal Reader backup and check browser storage.';
  }
};
document.body.dataset.editionReady = 'true';
const briefSection = document.querySelector('#brief');
const formatDay = new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long',day:'numeric',month:'long'});
const formatTime = new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
const dayInIndia = time => new Date(+new Date(time) + 19800000).toISOString().slice(0,10);
let edition = loadValue('news-edition', null) || JSON.parse(document.getElementById('initial-brief').textContent);
const storedNews = loadValue('newsBookmarks', []);
const newsBookmarks = new Map();
for (const story of Array.isArray(storedNews) ? storedNews : []) {
  if (validNewsStory(story)) newsBookmarks.set(storyKey(story),story);
}
const sourceNames = ['All sources',...Object.keys(sourceDomains)];
let selectedSource = 'All sources';
const storedNewsRead = loadValue('newsRead',[]);
const readNews = new Set(Array.isArray(storedNewsRead) ? storedNewsRead : []);
const controls = document.createElement('div');
controls.className = 'brief-controls';
const chips = document.createElement('div');
chips.setAttribute('role','group');
chips.setAttribute('aria-label','Filter news by source');
for (const name of sourceNames) {
  const chip = document.createElement('button');
  chip.textContent = name;
  chip.className = 'end';
  chip.onclick = () => { selectedSource = name; renderBrief(); };
  chips.append(chip);
}
function matchesSource(story) {
  if (selectedSource === 'All sources') return true;
  return publisherGroup(story) === selectedSource;
}
const markAll = document.createElement('button');
markAll.className = 'end';
markAll.textContent = 'Mark all as read';
function visibleNewsKeys() {
  return [...briefSection.querySelectorAll('.news-save')].filter(button => button.getClientRects().length).map(button => button.dataset.key);
}
function updateMarkButton() {
  markAll.disabled = !visibleNewsKeys().some(key => !readNews.has(key));
}
markAll.onclick = () => {
  const keys = visibleNewsKeys().filter(key => !readNews.has(key));
  const next = new Set([...readNews,...keys]);
  try { localStorage.setItem('minimal-reader:newsRead',JSON.stringify([...next])); }
  catch { showFeedback('Could not save read status.'); return; }
  keys.forEach(key => readNews.add(key));
  renderBrief();
  showFeedback(keys.length+(keys.length === 1 ? ' story marked as read.' : ' stories marked as read.'));
};
controls.append(chips,markAll);
briefSection.querySelector('.brief-head').after(controls);
document.querySelector('#earlier').addEventListener('toggle',updateMarkButton);
function aiControl(label,payload) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'end';
  button.textContent = label;
  const output = document.createElement('p');
  output.setAttribute('role','status');
  output.style.whiteSpace = 'pre-line';
  output.hidden = true;
  button.onpointerdown = event => event.preventDefault();
  button.onclick = async () => {
    output.hidden = false;
    const input = payload();
    if (!input) {
      output.textContent = 'Select up to 1,000 characters in this essay first.';
      return;
    }
    button.disabled = true;
    output.textContent = 'Working…';
    try {
      const response = await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
      const result = await response.json();
      output.textContent = response.ok ? result.text : result.error;
    } catch { output.textContent = 'Could not reach AI. Try again when online.'; }
    finally { button.disabled = false; }
  };
  return {button,output};
}
function storyCard(story) {
  const card = document.createElement('article');
  card.className = 'dispatch flex flex-col';
  const meta = document.createElement('small');
  for (const section of story.sections.filter(name => filter === 'Saved' || !hiddenSections.has(name))) {
    const tag = document.createElement('span');
    tag.className = 'section-tag';
    tag.textContent = section;
    meta.append(tag,' ');
  }
  for (const topic of story.tags || []) {
    if (story.sections.includes(topic)) continue;
    const tag = document.createElement('span');
    tag.className = 'section-tag';
    tag.textContent = topic;
    meta.append(tag,' ');
  }
  meta.append(story.publisher);
  if (readNews.has(storyKey(story))) meta.append(' · Read');
  const headline = document.createElement('h3');
  headline.textContent = story.title;
  const summary = document.createElement('p');
  summary.textContent = story.summary;
  const bottom = document.createElement('div');
  const stamp = document.createElement('time');
  stamp.dateTime = story.published;
  stamp.textContent = formatTime.format(new Date(story.published)) + ' IST';
  const source = document.createElement('a');
  source.href = story.url;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.textContent = 'Read original';
  const key = storyKey(story);
  const save = document.createElement('button');
  save.className = 'end news-save';
  save.textContent = newsBookmarks.has(key) ? 'Saved' : 'Save';
  save.setAttribute('aria-label', (newsBookmarks.has(key) ? 'Remove saved story: ' : 'Save story: ') + story.title);
  save.setAttribute('aria-pressed', newsBookmarks.has(key));
  save.onclick = () => {
    const next = new Map(newsBookmarks);
    if (next.has(key)) next.delete(key);
    else next.set(key,story);
    try {
      localStorage.setItem('minimal-reader:newsBookmarks', JSON.stringify([...next.values()]));
    } catch {
      briefSection.querySelector('[role=status]').textContent = 'Could not save this change. Check browser storage.';
      return;
    }
    showFeedback((next.has(key) ? 'Bookmark saved: ' : 'Bookmark removed: ')+story.title);
    if (!next.has(key) && labels.delete(key)) persistLabels();
    newsBookmarks.clear();
    for (const [id,item] of next) newsBookmarks.set(id,item);
    renderBrief();
    const replacement = [...briefSection.querySelectorAll('.news-save')].find(b => b.dataset.key === key);
    (replacement || document.querySelector('[data-kind="News"]')).focus({preventScroll:true});
  };
  save.dataset.key = key;
  bottom.append(stamp,source,shareButton(story.title,story.url),save);
  if (filter === 'Saved') bottom.append(organizeButton(key,story.title));
  card.append(meta,headline,summary,bottom);
  if (story.summary) {
    const ai = aiControl('TL;DR',()=>({action:'tldr',url:story.url}));
    bottom.append(ai.button);
    card.append(ai.output);
  }
  return card;
}
function renderBrief() {
  const today = dayInIndia(Date.now());
  document.querySelector('#edition-date').textContent = formatDay.format(Date.now());
  const savedNewsView = filter === 'Saved' && savedKind === 'News';
  const query = search.value.trim().toLowerCase();
  const searchingNews = !!query && !['Unread','Saved'].includes(filter);
  const enabled = savedNewsView || filter !== 'Saved';
  briefSection.hidden = !enabled;
  if (!enabled) return;
  const sourcing = !savedNewsView && !searchingNews && !['Unread','Anime'].includes(filter);
  chips.hidden = !sourcing;
  for (const chip of chips.children) {
    chip.hidden = mutedSources.has(chip.textContent);
    chip.setAttribute('aria-pressed',chip.textContent === selectedSource);
  }
  const merged = mergeStories((edition?.stories || []).filter(validNewsStory));
  document.querySelector('#brief-title').textContent = savedNewsView ? 'Saved news' : filter === 'Anime' ? 'Anime desk' : 'Today’s Brief';
  if (savedNewsView || searchingNews || filter === 'Unread') {
    let pool = [...newsBookmarks.values()];
    if (searchingNews || filter === 'Unread') {
      document.querySelector('#brief-title').textContent = filter === 'Unread' ? 'Unread news' : 'News results';
      pool = [...merged,...pool];
    }
    const items = mergeStories(pool).filter(item => {
      if (savedNewsView && !matchesLibrary(storyKey(item))) return false;
      if (!savedNewsView && !visibleStory(item)) return false;
      if (filter === 'Unread' && readNews.has(storyKey(item))) return false;
      const matchesSection = savedNewsView || filter === 'All' || filter === 'Unread' || item.sections.includes(filter);
      return matchesSection && [item.title,item.summary,item.publisher,...item.sections].some(text => text.toLowerCase().includes(query));
    }).sort((a,b) => Date.parse(b.published) - Date.parse(a.published));
    document.querySelector('#daily-stories').replaceChildren(...items.map(storyCard));
    const empty = document.querySelector('#brief-empty');
    empty.hidden = items.length > 0;
    empty.textContent = savedNewsView && (tagChoice.value || folderChoice.value) ? 'No saved stories match these filters.' : query ? 'No news stories match your search.' : filter === 'Unread' ? 'You’re caught up.' : 'Tap Save on a news story to keep it here.';
    document.querySelector('#earlier').hidden = true;
    document.querySelector('#checked').hidden = true;
    updateMarkButton();
    return;
  }
  const stories = merged.filter(story => visibleStory(story) &&
    (filter === 'All' || story.sections.includes(filter)) && (!sourcing || matchesSource(story)) && /^https:\/\//.test(story.url) &&
    Date.now() - Date.parse(story.published) <= 7*86400000 && Date.parse(story.published) <= Date.now());
  const current = stories.filter(story => dayInIndia(story.published) === today);
  // Give each section a place before filling spare slots with newer stories.
  const seen = new Set();
  const leads = current.filter(s => !seen.has(s.section) && seen.add(s.section));
  const picks = filter === 'Anime' ? current : [...leads,...current.filter(s => !leads.includes(s))].slice(0,5);
  document.querySelector('#daily-stories').replaceChildren(...picks.map(storyCard));
  const empty = document.querySelector('#brief-empty');
  empty.hidden = !!picks.length;
  empty.textContent = edition?.updated ? 'No stories dated today in this edition yet.' : 'The daily edition is unavailable. Your reading collection is ready below.';
  const past = stories.filter(s => dayInIndia(s.published) < today).slice(0,filter === 'Anime' ? stories.length : 5);
  const earlier = document.querySelector('#earlier');
  earlier.hidden = !past.length;
  earlier.querySelector('div').replaceChildren(...past.map(storyCard));
  updateMarkButton();
  document.querySelector('#checked').hidden = false;
  updateAge();
}
function updateAge() {
  const label = document.querySelector('#checked');
  if (label.hidden) return;
  const updated = Date.parse(edition?.updated);
  const minutes = Math.max(0,Math.floor((Date.now()-updated)/60000));
  if (!Number.isFinite(minutes)) {
    label.textContent = 'No update yet · Stale';
    label.removeAttribute('title');
    return;
  }
  const age = minutes < 1 ? 'just now' : minutes < 60 ? minutes+'m ago'
    : minutes < 1440 ? Math.floor(minutes/60)+'h ago' : Math.floor(minutes/1440)+'d ago';
  label.textContent = 'Updated '+age+(minutes >= 1440 ? ' · Stale' : '');
  label.title = formatTime.format(updated)+' IST';
}
setInterval(updateAge,60000);
let firstBriefRequest = true;
let fetchingBrief = false;
async function fetchBrief() {
  if (fetchingBrief) return;
  fetchingBrief = true;
  const loader = document.getElementById('brief-loader');
  const timer = firstBriefRequest && location.protocol !== 'file:' && navigator.onLine
    ? setTimeout(() => { loader.hidden = false; },200) : null;
  firstBriefRequest = false;
  if (location.protocol !== 'file:') {
    try {
      const response = await fetch('/api/brief',{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if (response.ok) {
        const next = await response.json();
        if (next.updated && Array.isArray(next.stories) && Date.parse(next.updated) >= (Date.parse(edition?.updated) || 0)) {
          edition = next;
          storeValue('news-edition', next);
        }
      }
    } catch { /* Keep the dated edition available offline. */ }
  }
  clearTimeout(timer);
  loader.hidden = true;
  fetchingBrief = false;
  renderBrief();
}
window.addEventListener('pagehide',stopNarration);
async function shareStory(title,url) {
  if (navigator.share) {
    try { await navigator.share({title,url}); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    showFeedback('Link copied');
  } catch {
    window.prompt('Copy this link',url);
  }
}
function shareButton(title,url) {
  const button = document.createElement('button');
  button.className = 'end';
  button.textContent = 'Share';
  button.setAttribute('aria-label','Share '+title);
  button.onclick = () => shareStory(title,url);
  return button;
}
for (const article of document.querySelectorAll('.reader')) {
  const toolbar = article.querySelector('.toolbar');
  const title = article.querySelector('h1').textContent;
  const url = new URL(location.href);
  url.search = '';
  url.hash = article.id;
  const button = document.createElement('button');
  button.textContent = 'Listen';
  button.disabled = !canNarrate;
  if (button.disabled) button.title = 'Read aloud is unavailable in this browser';
  button.onclick = () => listen(article, button, showFeedback);
  const print = document.createElement('button');
  print.textContent = 'Print';
  print.onclick = () => window.print();
  const prose = article.querySelector('.prose');
  const ai = aiControl('Explain simply',() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!prose.contains(range.startContainer) || !prose.contains(range.endContainer)) return null;
    const fragment = range.cloneContents();
    fragment.querySelectorAll('.passage-tools,textarea').forEach(el=>el.remove());
    fragment.querySelectorAll('p,h2,.passage').forEach(el=>el.append(' '));
    const text = fragment.textContent.replace(/\s+/g,' ').trim();
    return text && text.length<=1000 ? {action:'explain',id:article.id,selection:text} : null;
  });
  toolbar.append(button,shareButton(title,url.href),print,ai.button);
  toolbar.after(ai.output);
}
function storyShortcut(event) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      document.querySelector('dialog[open]') || event.target.closest('input,textarea,select,[contenteditable]')) return;
  const key = event.key;
  if (!['j','k','b','t'].includes(key)) return;
  event.preventDefault();
  if (key === 't') {
    if (event.repeat) return;
    const buttons = [...theme.querySelectorAll('[data-tone]')];
    const i = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
    buttons[(i+1)%buttons.length].click();
    return;
  }
  if (activeReader) {
    if (key === 'b') { if (!event.repeat) activeReader.querySelector('[data-save]').click(); return; }
    const cards = [...feed.querySelectorAll('.card:not([hidden])')];
    const i = cards.findIndex(card => card.dataset.id === activeReader.id);
    if (i >= 0) cards[i+(key === 'j' ? 1 : -1)]?.querySelector('a').click();
    return;
  }
  const cards = [...feed.querySelectorAll('.dispatch,.card')].filter(card => card.getClientRects().length);
  const i = cards.indexOf(document.activeElement.closest('.dispatch,.card'));
  if (key === 'b') {
    if (!event.repeat) (cards[i] || cards[0])?.querySelector('.news-save,[data-save]')?.click();
    return;
  }
  const index = i === -1 ? (key === 'j' ? 0 : cards.length-1) : i+(key === 'j' ? 1 : -1);
  const next = cards[index];
  if (next) {
    next.querySelector('a').focus({preventScroll:true});
    next.scrollIntoView({block:'nearest'});
  }
}
document.addEventListener('keydown',storyShortcut);

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function animateChange(element, frames) {
  if (!reducedMotion.matches && element?.animate) element.animate(frames, {duration:190,easing:'ease-out'});
}
let feedbackTimer;
let announcementTimer;
function showFeedback(message) {
  const region = document.getElementById('action-status');
  clearTimeout(announcementTimer);
  region.textContent = '';
  announcementTimer = setTimeout(() => { region.textContent = message; },50);
  const toast = document.querySelector('#save-feedback');
  toast.textContent = message;
  animateChange(toast,[{opacity:0},{opacity:1}]);
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { toast.textContent = ''; },1800);
}
function restoreTopic() {
  const requested = new URL(location.href).searchParams.get('topic');
  const buttons = [...feed.querySelectorAll('[data-filter]')];
  buttons.forEach(b => b.hidden = hiddenSections.has(b.dataset.filter));
  filter = !hiddenSections.has(requested) && buttons.some(b => b.dataset.filter === requested) ? requested : 'All';
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === filter));
  applyFilter();
}
const settingsDialog = document.getElementById('feed-settings');
document.getElementById('open-settings').onclick = () => settingsDialog.showModal();
function buildPreferences(field, names, excluded, key, checkedMeansExcluded) {
  for (const name of names) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = excluded.has(name) === checkedMeansExcluded;
    input.onchange = () => {
      if (input.checked === checkedMeansExcluded) excluded.add(name);
      else excluded.delete(name);
      storeValue(key,[...excluded]);
      if (mutedSources.has(selectedSource)) selectedSource = 'All sources';
      if (hiddenSections.has(filter)) {
        const url = new URL(location.href);
        url.searchParams.delete('topic');
        history.replaceState(history.state,'',url);
      }
      restoreTopic();
    };
    label.append(input,name);
    field.append(label);
  }
}
buildPreferences(document.getElementById('section-settings'),sectionNames,hiddenSections,'hiddenSections',false);
buildPreferences(document.getElementById('mute-settings'),Object.keys(sourceDomains),mutedSources,'mutedSources',true);
restoreTopic();
window.addEventListener('popstate', restoreTopic);
feed.querySelector('.tabs').addEventListener('click',event => {
  if (event.target.closest('[data-filter]')) animateChange(briefSection,[{opacity:.5,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
});
theme.addEventListener('click',() => animateChange(document.querySelector('main'),[{opacity:.65},{opacity:1}]));
document.addEventListener('keydown',event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !feed.hidden && !document.querySelector('dialog[open]') && !event.target.closest('input,textarea,[contenteditable]')) {
    event.preventDefault();
    search.focus();
    animateChange(search.parentElement,[{transform:'scale(.985)'},{transform:'scale(1)'}]);
  }
});
search.addEventListener('focus',() => search.parentElement.style.borderColor='var(--ink)');
search.addEventListener('blur',() => search.parentElement.style.removeProperty('border-color'));
const meter = document.querySelector('#reading-meter');
function updateMeter() {
  meter.hidden = !activeReader;
  if (!activeReader) return;
  const prose = activeReader.querySelector('.prose').getBoundingClientRect();
  const amount = (innerHeight-prose.top)/Math.max(1,prose.height);
  meter.style.transform = 'scaleX('+Math.max(0,Math.min(1,amount))+')';
}
window.addEventListener('scroll',updateMeter,{passive:true});
window.addEventListener('resize',updateMeter);
window.addEventListener('load',updateMeter);

if (new URLSearchParams(location.search).get('action') === 'search') search.focus();
const offlineBadge = document.getElementById('offline-badge');
function updateConnection() { offlineBadge.hidden = navigator.onLine; }
updateConnection();
window.addEventListener('online',updateConnection);
window.addEventListener('offline',updateConnection);

if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
  const updates = document.getElementById('update-toast');
  let reloadRequested = false;
  navigator.serviceWorker.addEventListener('controllerchange',() => {
    updates.hidden = true;
    if (reloadRequested) location.reload();
  });
  navigator.serviceWorker.register('/sw.js').then(registration => {
    function showWaiting() {
      updates.hidden = !(registration.waiting && navigator.serviceWorker.controller);
    }
    function watchInstall() {
      registration.installing?.addEventListener('statechange',showWaiting);
      showWaiting();
    }
    registration.addEventListener('updatefound',watchInstall);
    watchInstall();
    updates.querySelector('button').onclick = () => {
      if (!registration.waiting) return showWaiting();
      reloadRequested = true;
      registration.waiting.postMessage('ACTIVATE_UPDATE');
    };
  }).catch(error => console.warn('Offline setup failed', error));
}
fetchBrief();
document.addEventListener('visibilitychange', () => { if (!document.hidden) fetchBrief(); });
setInterval(() => { if (!document.hidden) fetchBrief(); }, 15*60*1000);
