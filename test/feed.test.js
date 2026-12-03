import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeed} from '../src/feed.js';

const now = Date.UTC(2026, 11, 3);
const source = ['News', 'Example', 'https://example.org/rss', 'example.org'];
function item({link = 'https://news.example.org/a', date = now, title = 'A &amp; B'} = {}) {
  return `<item><title>${title}</title><link>${link}</link><pubDate>${new Date(date).toUTCString()}</pubDate><description><![CDATA[<b>Short</b> summary]]></description></item>`;
}

test('reads RSS metadata, decodes entities and strips markup', () => {
  assert.deepEqual(parseFeed('<rss>' + item() + '</rss>', source, now), [{
    section:'News', publisher:'Example', title:'A & B', url:'https://news.example.org/a',
    published:new Date(now).toISOString(), summary:'Short summary'
  }]);
});

test('skips unusable articles without losing a valid sibling', () => {
  const invalid = [{link:'http://example.org/a'}, {link:'https://example.org.invalid/a'},
    {date:now + 1000}, {date:now - 7 * 86400000 - 1000}, {date:NaN}, {title:''}];
  const xml = invalid.map(item).join('') + item({date:now - 7 * 86400000});
  assert.equal(parseFeed(xml, source, now).length, 1);
  assert.deepEqual(parseFeed('<rss/>', source, now), []);
});

test('sorts newest first and applies the section limit', () => {
  const xml = Array.from({length:22}, (_, i) => item({date:now - (21-i)*1000, title:String(i)})).join('');
  assert.deepEqual(parseFeed(xml, source, now).map(s => s.title), ['21','20','19','18','17']);
  assert.equal(parseFeed(xml, ['Anime', ...source.slice(1)], now).length, 20);
});
