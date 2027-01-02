// Syncs upcoming agenda and recent missing screenings from the public VK
// community wall (cinemaclub_etv) via official VK API (wall.get).
// Run: VK_SERVICE_TOKEN=... node vk-sync.mjs
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {findCover} from './openlibrary.mjs';

const DOMAIN = 'cinemaclub_etv';
const OWNER_ID = -49739201;
const SEASON_ALBUM_ID = 170121197;
const VK_SINCE = '2026-11-25';
const MONTHS = {
  'января': 1, 'февраля': 2, 'марта': 3, 'апреля': 4, 'мая': 5, 'июня': 6,
  'июля': 7, 'августа': 8, 'сентября': 9, 'октября': 10, 'ноября': 11, 'декабря': 12
};
const CLUB_INDEX = [
  'Киноклуб', 'Книжный клуб', 'Артхаус-клуб', 'Аниме-клуб',
  'Хоррор-клуб', 'ТВ-клуб', 'Мульт-клуб', 'Философский клуб', 'Ностальжи-клуб'
];

export function normalizeClub(line) {
  const s = String(line || '').toLowerCase();
  if (/киноклуб/.test(s)) return 'Киноклуб';
  if (/книжн/.test(s)) return 'Книжный клуб';
  if (/арт[\s-]*хаус/.test(s)) return 'Артхаус-клуб';
  if (/аниме/.test(s)) return 'Аниме-клуб';
  if (/хоррор|horror/.test(s)) return 'Хоррор-клуб';
  if (/(?:тв|tv)[\s-]*клуб/.test(s)) return 'ТВ-клуб';
  if (/мульт/.test(s)) return 'Мульт-клуб';
  if (/философ/.test(s)) return 'Философский клуб';
  if (/ностальж/.test(s)) return 'Ностальжи-клуб';
  return null;
}

// Extracts the first balanced «...» span, supporting nested guillemets such as
// «Подростковый секс и смерть в лагере «Миазма»» (2026).
export function extractGuillemets(text) {
  const start = text.indexOf('«');
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '«') depth++;
    else if (text[i] === '»') {
      depth--;
      if (depth === 0) {
        const inner = text.slice(start + 1, i).trim();
        const after = text.slice(i + 1);
        const ym = after.match(/^\s*\(([^)]{1,40})\)/);
        const yearMatch = ym?.[1]?.match(/\b(1[89]\d{2}|20\d{2})\b/);
        return {title: inner, year: yearMatch ? yearMatch[1] : '', end: i + 1};
      }
    }
  }
  return null;
}

function inferYear(postDateSec, monthNum, dayNum) {
  const pd = new Date(postDateSec * 1000 + 5 * 3600 * 1000);
  const py = pd.getUTCFullYear();
  const pm = pd.getUTCMonth() + 1;
  let y = py;
  if (pm >= 10 && monthNum <= 2) y = py + 1;
  else if (pm === 1 && monthNum === 12) y = py - 1;
  const iso = `${y}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
  if (!Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) return '';
  const eventMs = Date.parse(iso + 'T12:00:00Z');
  const diffDays = (eventMs - postDateSec * 1000) / 86400000;
  // Ignore typos where an announcement points more than a week into the past or half a year ahead.
  if (diffDays < -7 || diffDays > 180) return '';
  return iso;
}

function clip(s, max) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return t.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,:;—–-]+$/, '') + '…';
}

function cleanAuthorGenitive(raw) {
  let s = raw.replace(/[—–-]\s*$/, '').replace(/\s+/g, ' ').trim();
  // Keep nominative names clean for common Russian genitive endings in book club announcements.
  const map = {
    'Вальтера Скотта': 'Вальтер Скотт',
    'Пантелеймона Сергеевича Романова': 'Пантелеймон Романов',
    'Ивана Александровича Гончарова': 'Иван Александрович Гончаров'
  };
  if (map[s]) return map[s];
  // Remove leading role words like "писателя", "драматурга —"
  s = s.replace(/^.*?(?:писателя|автора|драматурга|поэта|романа)\s*[—–-]?\s*/i, '').trim();
  return map[s] || s;
}

function extractSummary(clean, club) {
  const plot = clean.match(/(?:Сюжет|Краткое описание):\s*([^\n]+(?:\n(?!\n|Награды:|КиноПоиск|IMDB|IMDb|Адрес:|Интересные факты:|В клубе|Встречаемся|Всех желающих)[^\n]+)*)/i);
  if (plot) return clip(plot[1], 390);
  const paragraphs = clean.split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const skip = /^(?:Киноклуб|Арт[\s-]*хаус|Хоррор|Horror|Аниме|Мульт|Философ|Ностальж|ТВ|TV|Суббота|Воскресенье|Пятница|\d{1,2}\s+(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)|«|реж\.?:?|Автор:|Тема обсуждения:|🧠|Адрес:|КиноПоиск|IMDb|IMDB|Награды:|Дата первой публикации:|Обсуждение пройдёт|Книгу необходимо|Рассказы необходимо|В клубе пройдёт|Встречаемся по адресу|С собой можно|Всех желающих|Карагандинский книжный клуб)/i;
  for (const p of paragraphs) {
    if (skip.test(p)) continue;
    if (p.length < 35) continue;
    // Skip pure country lines like "Великобритания" or "Канада/Великобритания/США"
    if (/^[\p{L}\s/(),.-]{2,45}$/u.test(p) && !/[.!?]/.test(p)) continue;
    return clip(p, 390);
  }
  return '';
}

function extractCountries(clean) {
  const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
  const idx = lines.findIndex(l => /^реж\.?:?\s*/i.test(l));
  if (idx < 0 || !lines[idx + 1]) return [];
  const next = lines[idx + 1];
  if (next.length > 60 || /[:«»]|Сюжет|IMDB|КиноПоиск/i.test(next)) return [];
  return next.split(/[\/,]/).map(x => x.trim()).filter(Boolean).slice(0, 5);
}

export function parseBlock(text, postDateSec, postId, ownerId, isPaired, photoUrl) {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  if (/новый список для последующих|обсуждение результатов|итоги|опрос|поздравляем|голосование|умер|скончался/i.test(lines[0])) {
    return null;
  }
  const club = normalizeClub(lines[0]) || (lines[1] ? normalizeClub(lines[1]) : null);
  if (!club) return null;

  // Prefer date from header or explicit "Обсуждение пройдёт ..." sentence to avoid footer typos.
  const headerSlice = lines.slice(0, 6).join('\n');
  const dm = headerSlice.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/i)
    || clean.match(/Обсуждение пройдёт\s+(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/i);
  if (!dm) return null;
  const iso = inferYear(postDateSec, MONTHS[dm[2].toLowerCase()], +dm[1]);
  if (!iso) return null;

  const tm = headerSlice.match(/(?:в\s+|,\s*)([01]?\d|2[0-3])[:.]([0-5]\d)\b/)
    || clean.match(/Обсуждение пройдёт[^\n]*?в\s+([01]?\d|2[0-3])[:.]([0-5]\d)\b/i);
  const defaultTime = club === 'Философский клуб' ? '13:00' : club === 'Книжный клуб' ? '15:00' : '16:00';
  const time = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : defaultTime;

  let title = '', author = '', year = '';
  if (club === 'Философский клуб') {
    const am = clean.match(/Автор:\s*([^\n]+)/i);
    const thm = clean.match(/Тема обсуждения:\s*([^\n]+)/i);
    if (am) author = am[1].replace(/[^\p{L}\p{N}\s.,-]/gu, '').trim();
    if (thm) {
      const q = extractGuillemets(thm[1]);
      title = q ? q.title : thm[1].replace(/[«»"📖💻🧠]/g, '').trim();
      if (q?.year) year = q.year;
    }
  } else if (club === 'Книжный клуб') {
    const q = extractGuillemets(lines[0]);
    if (q) {
      title = q.title;
      const before = lines[0].slice(0, lines[0].indexOf('«')).replace(/[\s—–-]+$/, '');
      const am = before.match(/[—–-]\s*([^—–-]+)$/) || before.match(/(?:писателя|автора|романа|произведения)\s+([^—–-]+)$/i);
      if (am) author = cleanAuthorGenitive(am[1]);
    } else {
      const mStories = lines[0].match(/обсуждение\s+((?:сатирических\s+)?рассказов)[^—–-]*[—–-]\s*([^.\n]+)/i);
      if (mStories) {
        title = /сатирических/i.test(mStories[1]) ? 'Сатирические рассказы' : 'Рассказы';
        author = cleanAuthorGenitive(mStories[2]);
      }
    }
    const ym = clean.match(/Дата первой публикации:\s*(\d{4})/i);
    if (ym) year = ym[1];
  } else {
    const q = extractGuillemets(clean);
    if (q) {
      title = q.title;
      year = q.year;
    }
    const rm = clean.match(/реж\.?:?\s*([^\n]+)/i);
    if (rm) author = rm[1].trim();
  }

  if (!title) return null;
  const summary = extractSummary(clean, club);
  const countries = ['Книжный клуб', 'Философский клуб'].includes(club) ? [] : extractCountries(clean);
  const link = ownerId && postId ? `https://vk.ru/wall${ownerId}_${postId}` : '';

  return {
    postId,
    ownerId,
    isPaired,
    date: iso,
    time,
    club,
    title,
    author,
    year,
    summary,
    countries,
    link,
    photoUrl: photoUrl || ''
  };
}

function pickPhotoSizes(sizes) {
  if (!Array.isArray(sizes) || !sizes.length) return '';
  const sorted = sizes.slice().sort((a, b) => a.width - b.width);
  const best = sorted.find(s => s.width >= 480 && s.width <= 900) || sorted.find(s => s.width >= 480) || sorted.at(-1);
  return best?.url || '';
}

function pickPhotoUrl(post) {
  const photos = (post.attachments || []).filter(a => a.type === 'photo' && a.photo?.sizes?.length);
  if (!photos.length) return '';
  return pickPhotoSizes(photos[0].photo.sizes);
}

export function normTitle(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/g, '');
}

function shiftIsoDays(iso, deltaDays) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  return new Date(Date.parse(iso + 'T00:00:00Z') + deltaDays * 86400000).toISOString().slice(0, 10);
}

function parseSeasonCountries(raw) {
  return String(raw || '')
    .split(/[\/,]/)
    .map(x => x.trim().replace(/^ССР$/i, 'СССР'))
    .filter(x => x.length >= 2 && x.length <= 40 && !/^реж\.?/i.test(x))
    .slice(0, 5);
}

// Parses a single line from a VK season list or album caption, e.g.:
// «Эдди «Орёл» (2015) Великобритания, реж. Декстер Флетчер;
// Эдди «Орёл» (2015), реж.: Декстер Флетчер;
export function parseSeasonLine(rawLine, club = 'Киноклуб') {
  const line = String(rawLine || '').replace(/\s+/g, ' ').trim();
  if (!line || /^\*/.test(line)) return null;

  let title = '';
  let year = '';
  let rest = '';
  if (line.startsWith('«')) {
    const q = extractGuillemets(line);
    if (q && q.title) {
      title = q.title;
      year = q.year;
      rest = line.slice(q.end);
    } else {
      // Handle missing closing outer guillemet like «Эдди «Орёл» (2015)
      const tail = line.slice(1);
      const m = tail.match(/^(.+?)\s*\((\d{4}(?:\s*[-–]\s*\d{4})?)\)(.*)$/);
      if (!m) return null;
      title = m[1].trim();
      const opens = (title.match(/«/g) || []).length;
      const closes = (title.match(/»/g) || []).length;
      if (closes > opens) title = title.replace(/»+$/, '').trim();
      else if (opens > closes) title += '»';
      year = m[2].slice(0, 4);
      rest = m[3] || '';
    }
  } else {
    const m = line.match(/^(.+?)\s*\((\d{4}(?:\s*[-–]\s*\d{4})?)\)(.*)$/);
    if (!m) return null;
    title = m[1].replace(/^["„“”]+|["„“”]+$/g, '').trim();
    year = m[2].slice(0, 4);
    rest = m[3] || '';
  }

  title = title.replace(/\s+/g, ' ').trim();
  if (!title || title.length < 2) return null;
  if (!year) {
    const ym = rest.match(/\(\s*(1[89]\d{2}|20\d{2})/);
    if (ym) year = ym[1];
  }
  const afterYear = rest.replace(/^\s*\([^)]*\)\s*/, '').replace(/^,\s*/, '').trim();
  let dir = '';
  let countryPart = afterYear;
  const rm = afterYear.match(/,?\s*реж\.?:?\s*([^;\n]+)/i);
  if (rm) {
    dir = rm[1].replace(/[.;,\s]+$/, '').trim();
    countryPart = afterYear.slice(0, rm.index).trim();
  }
  const countries = parseSeasonCountries(countryPart.replace(/[.;,\s]+$/, ''));
  return {
    title,
    year: year ? Number(year) : null,
    dir,
    countries,
    club
  };
}

export function parseSeasonPosts(posts) {
  const latestByClub = new Map();
  const sorted = (posts || []).slice().sort((a, b) => (b.date || 0) - (a.date || 0));
  for (const post of sorted) {
    const text = String(post.text || '').trim();
    if (!text) continue;
    const firstLine = text.split('\n')[0].trim();
    if (!/новый\s+список\s+для\s+последующих/i.test(firstLine)) continue;
    const club = normalizeClub(firstLine) || 'Киноклуб';
    if (latestByClub.has(club)) continue;
    const listDate = new Date((post.date || 0) * 1000 + 5 * 3600 * 1000).toISOString().slice(0, 10);
    const link = post.owner_id && post.id ? `https://vk.ru/wall${post.owner_id}_${post.id}` : '';
    const paragraphs = text.split(/\n{2,}/).slice(1);
    const items = [];
    for (const para of paragraphs) {
      const lines = para.split('\n').map(l => l.trim()).filter(Boolean);
      const parsed = [];
      for (const l of lines) {
        if (/^\*/.test(l)) continue;
        const item = parseSeasonLine(l, club);
        if (item) parsed.push(item);
      }
      // Diptychs in one paragraph often put shared country & director only on the last line.
      const sharedDir = parsed.findLast(x => x.dir)?.dir || '';
      const sharedCountries = parsed.findLast(x => x.countries.length)?.countries || [];
      for (const item of parsed) {
        items.push({
          ...item,
          dir: item.dir || sharedDir,
          countries: item.countries.length ? item.countries : sharedCountries,
          listDate,
          link,
          source: 'wall'
        });
      }
    }
    if (items.length) latestByClub.set(club, items);
  }
  // Order: Киноклуб first, then other clubs in CLUB_INDEX order.
  return [...latestByClub.entries()]
    .sort(([a], [b]) => (CLUB_INDEX.indexOf(a) + 1 || 99) - (CLUB_INDEX.indexOf(b) + 1 || 99))
    .flatMap(([, list]) => list);
}

export function parseSeasonAlbum(photos) {
  const items = [];
  for (const photo of photos || []) {
    const raw = String(photo.text || '').trim();
    if (!raw) continue;
    // Handle multi-film diptych captions such as:
    // "Жан Марк или супружеская жизнь (1964), Франсуаза, или Супружеская жизнь (1964), реж.: Андре Кайят;"
    const parts = raw.split(/(?<=\(\d{4}\))\s*[,;\n]+\s*(?!реж\.?)/i).map(s => s.trim()).filter(Boolean);
    const parsed = parts.map(p => parseSeasonLine(p, 'Киноклуб')).filter(Boolean);
    if (!parsed.length) continue;
    const sharedDir = parsed.findLast(x => x.dir)?.dir || '';
    const sharedCountries = parsed.findLast(x => x.countries.length)?.countries || [];
    const listDate = new Date((photo.date || 0) * 1000 + 5 * 3600 * 1000).toISOString().slice(0, 10);
    const ownerId = photo.owner_id || OWNER_ID;
    for (const item of parsed) {
      items.push({
        ...item,
        dir: item.dir || sharedDir,
        countries: item.countries.length ? item.countries : sharedCountries,
        listDate,
        photoId: photo.id,
        photoUrl: pickPhotoSizes(photo.sizes),
        link: photo.id ? `https://vk.ru/photo${ownerId}_${photo.id}` : '',
        source: 'album'
      });
    }
  }
  return items;
}

export function isScreenedInJournal(item, journalRows) {
  const target = normTitle(item?.title);
  if (!target) return false;
  const itemYear = item?.year ? Number(String(item.year).slice(0, 4)) : null;
  const cutoff = item?.listDate ? shiftIsoDays(item.listDate, -7) : '';
  for (const r of journalRows || []) {
    const date = Array.isArray(r) ? r[0] : r.date;
    const title = Array.isArray(r) ? r[2] : r.title;
    const rawYear = Array.isArray(r) ? r[4] : r.year;
    if (cutoff && date && date < cutoff) continue;
    const rk = normTitle(title);
    if (!rk) continue;
    const rowYear = rawYear ? Number(String(rawYear).slice(0, 4)) : null;
    const yearClose = !itemYear || !rowYear || Math.abs(rowYear - itemYear) <= 1;
    if (rk === target && yearClose) return true;
    if (itemYear && rowYear && Math.abs(rowYear - itemYear) <= 1 && rk.length >= 5 && target.length >= 5) {
      if (rk.includes(target) || target.includes(rk)) return true;
    }
  }
  return false;
}

export function buildSeasonItems(wallPosts, albumPhotos, journalRows, prevItems = []) {
  const prevByKey = new Map();
  for (const p of prevItems || []) {
    prevByKey.set(`${normTitle(p.title)}|${p.year || ''}`, p);
  }
  const merged = new Map();
  const add = (item) => {
    const key = `${normTitle(item.title)}|${item.year || ''}`;
    if (!normTitle(item.title)) return;
    const existing = merged.get(key);
    if (!existing) {
      const prev = prevByKey.get(key);
      // Carry over prior TMDB/rating enrichment so vk-sync doesn't discard what sync.mjs added.
      const keep = prev ? {
        ...(prev.tm ? {tm: prev.tm} : {}),
        ...(prev.id ? {id: prev.id} : {}),
        ...(prev.imdbId ? {imdbId: prev.imdbId} : {}),
        ...(prev.kp != null ? {kp: prev.kp} : {}),
        ...(prev.imdb != null ? {imdb: prev.imdb} : {}),
        ...(prev.min ? {min: prev.min} : {}),
        ...(prev.summary ? {summary: prev.summary} : {}),
        ...(prev.genres?.length ? {genres: prev.genres} : {}),
        ...(prev.actors?.length ? {actors: prev.actors} : {}),
        ...(prev.poster ? {poster: prev.poster} : {})
      } : {};
      merged.set(key, {...keep, ...item});
    } else {
      merged.set(key, {
        ...existing,
        dir: existing.dir || item.dir,
        countries: existing.countries?.length ? existing.countries : item.countries,
        photoId: existing.photoId || item.photoId,
        photoUrl: existing.photoUrl || item.photoUrl,
        listDate: item.listDate && (!existing.listDate || item.listDate > existing.listDate) ? item.listDate : existing.listDate
      });
    }
  };
  for (const item of parseSeasonPosts(wallPosts)) add(item);
  for (const item of parseSeasonAlbum(albumPhotos)) add(item);
  return [...merged.values()].filter(item => !isScreenedInJournal(item, journalRows));
}

export function parseWall(posts) {
  const byKey = new Map();
  for (const post of posts) {
    const raw = String(post.text || '').trim();
    if (!raw) continue;
    const parts = raw.split(/\n\s*(?:-\s*-\s*-\s*(?:-\s*)*|---+|\u2014{3,})\s*\n/);
    const isPaired = parts.length > 1;
    const photoUrl = pickPhotoUrl(post);
    for (const part of parts) {
      const ev = parseBlock(part, post.date, post.id, post.owner_id, isPaired, photoUrl);
      if (!ev) continue;
      const key = `${ev.date}|${ev.club}`;
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, ev);
      } else {
        // Prefer dedicated single-event posts (and newer posts among equals) while preserving missing metadata.
        const preferNew = (prev.isPaired && !ev.isPaired) || (prev.isPaired === ev.isPaired && ev.postId > prev.postId);
        const primary = preferNew ? ev : prev;
        const secondary = preferNew ? prev : ev;
        byKey.set(key, {
          ...primary,
          year: primary.year || secondary.year,
          author: primary.author || secondary.author,
          summary: primary.summary.length >= secondary.summary.length ? primary.summary : secondary.summary,
          countries: primary.countries.length ? primary.countries : secondary.countries,
          photoUrl: primary.photoUrl || secondary.photoUrl
        });
      }
    }
  }
  return [...byKey.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// Merges VK fallback past screenings into a journal dataset without duplicating
// any date+club already recorded in the official Google Sheet.
export function mergeVkIntoJournal(journal, vkEntries, day) {
  const existing = new Set(journal.rows.map(r => `${r[0]}|${r[1]}`));
  const rows = journal.rows.slice();
  const extras = {...(journal.extras || {})};
  let added = 0;
  for (const entry of vkEntries || []) {
    const r = entry.row;
    if (!Array.isArray(r) || r.length !== 5) continue;
    if (r[0] > day || r[0] < VK_SINCE) continue;
    const key = `${r[0]}|${r[1]}`;
    if (existing.has(key)) continue;
    existing.add(key);
    rows.push(r);
    const code = JSON.stringify(r);
    if (entry.extras && Object.keys(entry.extras).length) {
      extras[code] = {...entry.extras, ...(extras[code] || {})};
    }
    added++;
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return {...journal, rows, extras, added};
}

async function downloadPoster(url, targetPath) {
  if (!url) return false;
  if (fs.existsSync(targetPath)) return true;
  const res = await fetch(url, {signal: AbortSignal.timeout(15000)});
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  // Verify JPEG magic header (FF D8 FF) and reasonable size.
  if (buf.length < 2000 || buf.length > 600_000 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    return false;
  }
  fs.mkdirSync(targetPath.slice(0, targetPath.lastIndexOf('/')), {recursive: true});
  fs.writeFileSync(targetPath, buf);
  return true;
}

async function vkApi(method, params, token) {
  const body = new URLSearchParams({...params, v: '5.199', access_token: token});
  const res = await fetch(`https://api.vk.ru/method/${method}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body,
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw Error('VK HTTP ' + res.status);
  const data = await res.json();
  if (data.error) throw Error(`VK API error ${data.error.error_code}: ${data.error.error_msg}`);
  return data.response;
}

async function fetchWall(token, total = 200) {
  const all = [];
  for (let offset = 0; offset < total; offset += 100) {
    const resp = await vkApi('wall.get', {domain: DOMAIN, count: String(Math.min(100, total - offset)), offset: String(offset)}, token);
    const items = resp?.items || [];
    all.push(...items);
    if (items.length < 100) break;
  }
  return all;
}

async function fetchSeasonAlbum(token) {
  try {
    const resp = await vkApi('photos.get', {
      owner_id: String(OWNER_ID),
      album_id: String(SEASON_ALBUM_ID),
      count: '100',
      rev: '1'
    }, token);
    return resp?.items || [];
  } catch {
    return [];
  }
}

async function main() {
  const token = process.env.VK_SERVICE_TOKEN || '';
  if (!token) throw Error('Missing VK_SERVICE_TOKEN');

  const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Almaty'}).format(new Date());
  const cutoff45 = new Date(Date.parse(today + 'T00:00:00Z') - 45 * 86400000).toISOString().slice(0, 10);
  const [posts, albumPhotos] = await Promise.all([fetchWall(token, 200), fetchSeasonAlbum(token)]);
  const events = parseWall(posts);

  const journalPath = 'public/journal.json';
  const currentJournal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
  const existingSlots = new Set(currentJournal.rows.map(r => `${r[0]}|${r[1]}`));

  // Prepare agenda.json (since VK_SINCE / last 45 days + upcoming) and vk-journal.json (past since VK_SINCE).
  const agendaStart = cutoff45 > VK_SINCE ? cutoff45 : VK_SINCE;
  const agendaRows = [];
  const vkJournalMap = new Map();
  if (fs.existsSync('vk-journal.json')) {
    try {
      const prev = JSON.parse(fs.readFileSync('vk-journal.json', 'utf8'));
      for (const e of prev.entries || []) vkJournalMap.set(`${e.row[0]}|${e.row[1]}`, e);
    } catch {}
  }

  for (const ev of events) {
    const isAgenda = ev.date >= agendaStart;
    const eventEndMs = Date.parse(`${ev.date}T${ev.time || '16:00'}:00+05:00`) + 2 * 3600000;
    const isPastJournal = ev.date >= VK_SINCE && Date.now() >= eventEndMs;
    if (!isAgenda && !isPastJournal) continue;
    const slot = `${ev.date}|${ev.club}`;
    const isNewPast = isPastJournal && !existingSlots.has(slot);
    const isUpcoming = Date.now() < eventEndMs;

    let posterRel = '';
    const file = `public/posters/vk-${ev.postId}.jpg`;
    if (fs.existsSync(file)) {
      posterRel = `posters/vk-${ev.postId}.jpg`;
    } else if (ev.photoUrl && (isUpcoming || isNewPast)) {
      if (await downloadPoster(ev.photoUrl, file)) {
        posterRel = `posters/vk-${ev.postId}.jpg`;
      }
    }

    const clubIdx = CLUB_INDEX.indexOf(ev.club);
    if (isAgenda && clubIdx >= 0) {
      const ddmmyyyy = ev.date.split('-').reverse().join('.');
      const id = `vk-${ev.date}-${clubIdx}`;
      const desc = ev.author && !ev.summary.includes(ev.author)
        ? `${ev.author}${ev.summary ? ' · ' + ev.summary : ''}`
        : ev.summary;
      agendaRows.push([
        ddmmyyyy,
        ev.time,
        ev.club,
        ev.title,
        ev.year,
        '',
        clip(desc, 450),
        posterRel,
        ev.link,
        '',
        'Готово',
        id
      ]);
    }

    if (isPastJournal) {
      const isBook = ['Книжный клуб', 'Философский клуб'].includes(ev.club);
      const extras = {};
      if (ev.summary) extras.summary = ev.summary;
      if (ev.countries.length) extras.countries = ev.countries;
      const prevBookCover = vkJournalMap.get(slot)?.extras?.cover;
      if (isBook && prevBookCover) {
        extras.cover = prevBookCover;
      } else if (isBook && isNewPast) {
        let cover = null;
        try {
          const hit = await findCover(ev.title, ev.author);
          if (hit?.cover) cover = hit.cover;
        } catch {}
        if (!cover && posterRel) {
          const bookFile = `public/posters/books/vk-${ev.postId}.jpg`;
          fs.mkdirSync('public/posters/books', {recursive: true});
          fs.copyFileSync(`public/${posterRel}`, bookFile);
          cover = `p:vk-${ev.postId}.jpg`;
        }
        if (cover) extras.cover = cover;
      } else if (!isBook && posterRel && !ev.isPaired) {
        extras.poster = posterRel;
      }
      vkJournalMap.set(slot, {
        row: [ev.date, ev.club, ev.title, ev.author, ev.year],
        extras,
        postId: ev.postId
      });
    }
  }

  const nowIso = new Date().toISOString();
  const agenda = {checked: nowIso, source: 'vk', rows: agendaRows};
  fs.writeFileSync('public/agenda.json', JSON.stringify(agenda, null, 2) + '\n');

  const vkEntries = [...vkJournalMap.values()].sort((a, b) => a.row[0].localeCompare(b.row[0]));
  fs.writeFileSync('vk-journal.json', JSON.stringify({checked: nowIso, since: VK_SINCE, entries: vkEntries}, null, 2) + '\n');

  // Merge missing past entries into public/journal.json and refresh status.json.
  const merged = mergeVkIntoJournal(currentJournal, vkEntries, today);
  if (merged.added > 0) {
    const out = {
      checked: nowIso,
      through: today > (currentJournal.through || '') ? today : currentJournal.through,
      rows: merged.rows,
      notes: merged.notes,
      extras: merged.extras,
      skipped: merged.skipped || 0
    };
    fs.writeFileSync(journalPath, JSON.stringify(out));
    fs.writeFileSync('public/status.json', JSON.stringify({
      checked: out.checked,
      count: out.rows.length,
      last: out.rows.at(-1)[0],
      skipped: out.skipped
    }));
  }

  // Build public/season.json from VK album 170121197 + latest "Новый список для последующих..." wall posts,
  // excluding any film already screened in the journal.
  const seasonPath = 'public/season.json';
  let prevSeason = [];
  if (fs.existsSync(seasonPath)) {
    try { prevSeason = JSON.parse(fs.readFileSync(seasonPath, 'utf8')).items || []; } catch {}
  }
  const seasonRaw = buildSeasonItems(posts, albumPhotos, merged.rows, prevSeason);
  const seasonItems = [];
  for (const item of seasonRaw) {
    let poster = item.poster || '';
    if (!poster && item.photoId && item.photoUrl) {
      const target = `public/posters/vk-p-${item.photoId}.jpg`;
      if (await downloadPoster(item.photoUrl, target)) {
        poster = `posters/vk-p-${item.photoId}.jpg`;
      }
    }
    const {photoUrl, photoId, ...cleanItem} = item;
    if (poster) cleanItem.poster = poster;
    seasonItems.push(cleanItem);
  }
  fs.writeFileSync(seasonPath, JSON.stringify({checked: nowIso, albumId: SEASON_ALBUM_ID, items: seasonItems}, null, 2) + '\n');

  console.log({
    agenda: agendaRows.length,
    upcoming: agendaRows.filter(r => r[0].split('.').reverse().join('-') >= today).length,
    vkJournal: vkEntries.length,
    addedToJournal: merged.added,
    season: seasonItems.length
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
