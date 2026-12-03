import test from 'node:test';
import assert from 'node:assert/strict';
import {validBackup} from '../src/backup.js';

const catalog = {
  articleIds:['walk'], sectionNames:['News'], sourceDomains:{BBC:['bbc.com']},
  settings:[{key:'textSize', values:[16,19]}],
  passages:new Set(['walk:0']), blockCounts:new Map([['walk',2]])
};
function backup() {
  return {format:'minimal-reader', schema:1, data:{
    bookmarkLabels:{walk:{folder:'Weekend',tags:['later']}}, hiddenSections:[], mutedSources:[],
    newsRead:[], newsBookmarks:[], bookmarks:['walk'], read:[], visits:[], theme:'dark',
    textSize:1, highlights:{'walk:0':'Read again'}, 'position:walk':{block:1,fraction:1,offset:0}
  }};
}

test('accepts a schema-1 backup with or without the optional reading habit', () => {
  const file = backup();
  assert.equal(validBackup(file, catalog), true);
  file.data.readingHabit = {week:0,total:0,ms:0,ids:['walk']};
  assert.equal(validBackup(file, catalog), true);
});

test('rejects unknown formats and schemas', () => {
  for (const file of [null, {}, {...backup(),schema:2}, {...backup(),format:'other'}]) {
    assert.equal(validBackup(file, catalog), false);
  }
});

for (const [key, value] of Object.entries({
  bookmarks:['missing'], highlights:{'walk:9':'note'}, hiddenSections:['Missing'],
  mutedSources:['Missing'], newsBookmarks:[{}], bookmarkLabels:{walk:{tags:'later'}},
  readingHabit:{week:0,total:-1,ms:0,ids:[]}, textSize:2,
  'position:walk':{block:2,fraction:0,offset:0}
})) {
  test(`rejects invalid ${key}`, () => {
    const file = backup();
    file.data[key] = value;
    assert.equal(validBackup(file, catalog), false);
  });
}
