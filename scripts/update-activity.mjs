import { readFile, writeFile } from 'node:fs/promises';

const output = 'dist/activity.json';

async function fetchCalendar() {
  const response = await fetch('https://github.com/users/frxncois00/contributions', {
    headers: { 'Accept-Language': 'en-US', 'User-Agent': 'frxncois-portfolio' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}`);
  const html = await response.text();

  // GitHub stores intensity on each day and its exact count in a linked tooltip.
  const counts = new Map();
  for (const [, id, count] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on /gi)) {
    counts.set(id, count === 'No' ? 0 : Number(count.replaceAll(',', '')));
  }

  const days = {};
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const date = cell.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const level = cell.match(/data-level="([0-4])"/)?.[1];
    const id = cell.match(/\bid="([^"]+)"/)?.[1];
    const count = counts.get(id);
    if (!date || level === undefined || !Number.isInteger(count)) {
      throw new Error('GitHub returned an incomplete contribution day');
    }
    days[date] = [count, Number(level)];
  }

  const dates = Object.keys(days).sort();
  if (dates.length < 365 || dates.some((date, index) => Date.parse(date) !== Date.parse(dates[0]) + index * 86400000)) {
    throw new Error('Expected a full year of consecutive contribution dates');
  }
  return Object.fromEntries(dates.map(date => [date, days[date]]));
}

try {
  const days = await fetchCalendar();
  const updated = Math.floor(Date.now() / 1000);
  await writeFile(output, JSON.stringify({ updated, days }) + '\n');
  console.log(`Updated ${Object.keys(days).length} contribution days`);
} catch (error) {
  // A failed refresh must not replace the deployed calendar with an older copy.
  if (process.env.GITHUB_EVENT_NAME === 'schedule') throw error;
  const saved = JSON.parse(await readFile(output, 'utf8'));
  if (!saved.updated || Object.keys(saved.days).length < 365) throw error;
  console.warn(`::warning::${error.message}. Using the bundled calendar.`);
}
