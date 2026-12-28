// Automatically appends newly passed screenings from VK (cinemaclub_etv)
// into the Google Sheet "Список" (A:E) without altering formatting, layout,
// headers, or existing rows.
// Run in GitHub Actions every Friday at 18:00 Karaganda time (13:00 UTC).
import {fileURLToPath} from 'node:url';
import {parseWall} from './vk-sync.mjs';

const DOMAIN = 'cinemaclub_etv';
const SHEET_NAME = 'Список';
const SINCE = '2026-12-01';

const norm = x => String(x || '').toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]/gu, '');

function toIso(ddmmyyyy) {
  const m = String(ddmmyyyy || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function toSheetDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function findMissingSheetRows(sheetRows, vkEvents, today) {
  const existing = [];
  const bySlot = new Set();
  for (let i = 1; i < sheetRows.length; i++) {
    const r = sheetRows[i] || [];
    const iso = toIso(r[0]);
    if (!iso) continue;
    const club = String(r[4] || '').trim();
    const title = String(r[1] || '').trim();
    bySlot.add(`${iso}|${club}`);
    existing.push({rowNum: i + 1, iso, club, nt: norm(title)});
  }

  const missing = [];
  for (const ev of vkEvents || []) {
    if (!ev.date || ev.date < SINCE || ev.date > today) continue;
    if (bySlot.has(`${ev.date}|${ev.club}`)) continue;
    const nt = norm(ev.title);
    const evMs = Date.parse(ev.date + 'T12:00:00Z');
    const dupNearby = existing.some(e => {
      const diff = Math.abs(Date.parse(e.iso + 'T12:00:00Z') - evMs) / 86400000;
      return diff <= 2 && nt.length >= 4 && e.nt && (e.nt.includes(nt) || nt.includes(e.nt));
    });
    if (dupNearby) continue;
    bySlot.add(`${ev.date}|${ev.club}`);
    missing.push({
      iso: ev.date,
      values: [toSheetDate(ev.date), ev.title, ev.author || '', ev.year || '', ev.club]
    });
  }
  return missing.sort((a, b) => a.iso.localeCompare(b.iso));
}

async function fetchVkPosts(token, count = 40) {
  const body = new URLSearchParams({domain: DOMAIN, count: String(count), v: '5.199', access_token: token});
  const res = await fetch('https://api.vk.ru/method/wall.get', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body,
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw Error('VK HTTP ' + res.status);
  const data = await res.json();
  if (data.error) throw Error(`VK API error ${data.error.error_code}: ${data.error.error_msg}`);
  return data.response?.items || [];
}

async function sheetsApi(path, token, opts = {}) {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw Error(`Sheets API HTTP ${res.status}: ${msg.slice(0, 300)}`);
  }
  return res.json();
}

async function main() {
  const sheetId = process.env.SHEET_ID || '';
  const vkToken = process.env.VK_SERVICE_TOKEN || '';
  const accessToken = process.env.GOOGLE_ACCESS_TOKEN || '';
  const dryRun = process.argv.includes('--dry-run');

  if (!/^[A-Za-z0-9_-]{20,100}$/.test(sheetId)) throw Error('Missing or invalid SHEET_ID');
  if (!vkToken) throw Error('Missing VK_SERVICE_TOKEN');
  if (!dryRun && !accessToken) throw Error('Missing GOOGLE_ACCESS_TOKEN');

  const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Almaty'}).format(new Date());
  const posts = await fetchVkPosts(vkToken, 40);
  const vkEvents = parseWall(posts);

  const range = encodeURIComponent(`${SHEET_NAME}!A:F`);
  const sheetData = await sheetsApi(`${sheetId}/values/${range}`, accessToken);
  const sheetRows = sheetData.values || [];
  if (sheetRows.length < 1000 || sheetRows[0]?.[0] !== 'Дата') {
    throw Error('Unexpected sheet header or partial read');
  }

  const missing = findMissingSheetRows(sheetRows, vkEvents, today);
  if (!missing.length) {
    console.log({checked: new Date().toISOString(), today, totalRows: sheetRows.length - 1, added: 0});
    return;
  }

  if (dryRun) {
    console.log({dryRun: true, wouldAdd: missing});
    return;
  }

  // Find the last dated row in the sheet to decide append vs chronological insert.
  const dated = [];
  for (let i = 1; i < sheetRows.length; i++) {
    const iso = toIso(sheetRows[i]?.[0]);
    if (iso) dated.push({rowNum: i + 1, iso});
  }
  const lastIso = dated.at(-1)?.iso || '';
  const toAppend = missing.filter(m => m.iso >= lastIso);
  const toInsert = missing.filter(m => m.iso < lastIso);

  // Insert out-of-order rows from bottom to top so earlier row numbers never shift.
  if (toInsert.length) {
    const plan = toInsert.map(m => {
      const next = dated.find(d => d.iso > m.iso);
      return {m, rowNum: next ? next.rowNum : sheetRows.length + 1};
    }).sort((a, b) => b.rowNum - a.rowNum);

    for (const item of plan) {
      await sheetsApi(`${sheetId}:batchUpdate`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          requests: [{
            insertDimension: {
              range: {sheetId: 0, dimension: 'ROWS', startIndex: item.rowNum - 1, endIndex: item.rowNum},
              inheritFromBefore: true
            }
          }]
        })
      });
      const cellRange = encodeURIComponent(`${SHEET_NAME}!A${item.rowNum}:E${item.rowNum}`);
      await sheetsApi(`${sheetId}/values/${cellRange}?valueInputOption=USER_ENTERED`, accessToken, {
        method: 'PUT',
        body: JSON.stringify({values: [item.m.values]})
      });
    }
  }

  // Append chronological tail rows in one call.
  if (toAppend.length) {
    const appendRange = encodeURIComponent(`${SHEET_NAME}!A:E`);
    await sheetsApi(`${sheetId}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, accessToken, {
      method: 'POST',
      body: JSON.stringify({values: toAppend.map(m => m.values)})
    });
  }

  console.log({
    checked: new Date().toISOString(),
    today,
    added: missing.length,
    rows: missing.map(m => m.values)
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
