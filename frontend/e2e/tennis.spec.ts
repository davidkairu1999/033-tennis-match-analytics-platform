import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

type Match = { id: string; tournament: string; winner_id: string; played_on: string; surface: string };
type Stats = {
  matches: number; wins: number; losses: number; win_percentage: number | null;
  surfaces: Array<{ surface: string; matches: number; wins: number; losses: number }>;
  form: Array<{ match_id: string; played_on: string; tournament: string; cumulative_matches: number; cumulative_wins: number; cumulative_win_percentage: number }>;
};
type HeadToHead = { matches: number; player_a_wins: number; player_b_wins: number; history: Match[] };
const mutationHeaders = { Origin: 'http://127.0.0.1:8033', 'X-Requested-With': 'Project100' };
const seedRange = 'start=2026-10-01&end=2026-12-01';

async function get<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(path);
  expect(response.ok()).toBe(true);
  return await response.json() as T;
}

async function openWorkspace(page: Page) {
  await page.goto('/');
  await expect(page.getByLabel('Primary player', { exact: true })).toHaveValue('p1');
  await expect(page.getByRole('table', { name: 'Match history for selected filters' })).toBeVisible();
}

test('real match create, reload, persistent update and confirmed deletion', async ({ page, request }) => {
  let createdId: string | undefined;
  try {
    await openWorkspace(page);
    await page.getByRole('button', { name: 'Add match', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Tournament', { exact: true }).fill('Browser persistence exhibition');
    await dialog.getByLabel('Match date', { exact: true }).fill('2026-11-20');
    await dialog.getByLabel('Surface', { exact: true }).selectOption('hard');
    await dialog.getByLabel('Player one', { exact: true }).selectOption('p1');
    await dialog.getByLabel('Player two', { exact: true }).selectOption('p1');
    await dialog.getByRole('button', { name: 'Save match', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Choose two different players.');
    await dialog.getByLabel('Player two', { exact: true }).selectOption('p2');
    await dialog.getByLabel('Winner', { exact: true }).selectOption('p1');
    await dialog.getByRole('button', { name: 'Save match', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const matchTable = page.getByRole('table', { name: 'Match history for selected filters' });
    await expect(matchTable).toContainText('Browser persistence exhibition');
    const records = await get<Match[]>(request, '/api/matches');
    const created = records.find(match => match.tournament === 'Browser persistence exhibition');
    expect(created).toBeDefined();
    createdId = created!.id;
    expect(created!.winner_id).toBe('p1');
    await page.reload();
    await expect(matchTable).toContainText('Browser persistence exhibition');
    await page.getByRole('button', { name: `Edit match ${createdId}`, exact: true }).click();
    await dialog.getByLabel('Tournament', { exact: true }).fill('Edited browser exhibition');
    await dialog.getByLabel('Winner', { exact: true }).selectOption('p2');
    await dialog.getByLabel('Surface', { exact: true }).selectOption('clay');
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(matchTable).toContainText('Edited browser exhibition');
    const updated = (await get<Match[]>(request, '/api/matches')).find(match => match.id === createdId);
    expect(updated).toMatchObject({ tournament: 'Edited browser exhibition', winner_id: 'p2', surface: 'clay' });
    await page.reload();
    await expect(matchTable).toContainText('Edited browser exhibition');
    await page.getByRole('button', { name: `Delete match ${createdId}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Keep match', exact: true }).click();
    await expect(matchTable).toContainText('Edited browser exhibition');
    await page.getByRole('button', { name: `Delete match ${createdId}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Confirm deletion', exact: true }).click();
    await expect(matchTable).not.toContainText('Edited browser exhibition');
    expect((await get<Match[]>(request, '/api/matches')).some(match => match.id === createdId)).toBe(false);
    createdId = undefined;
    await page.reload();
    await expect(matchTable.locator('tbody tr')).toHaveCount(5);
  } finally {
    if (createdId) await request.delete(`/api/matches/${createdId}`, { headers: mutationHeaders });
  }
});

test('player selection reverses head-to-head labels without changing match evidence', async ({ page, request }) => {
  await openWorkspace(page);
  const forward = await get<HeadToHead>(request, `/api/head-to-head?player_a_id=p1&player_b_id=p2&${seedRange}`);
  expect([forward.matches, forward.player_a_wins, forward.player_b_wins]).toEqual([3, 2, 1]);
  const region = page.getByRole('region', { name: 'Head-to-head', exact: true });
  await expect(region).toContainText('Maya Rowan');
  await expect(region).toContainText('Eli Mercer');
  await expect(region.locator('.head-score > div').first().locator('strong')).toHaveText('2');
  await expect(region.locator('.head-score > div').last().locator('strong')).toHaveText('1');
  await page.getByText('View head-to-head matches', { exact: true }).click();
  const history = page.getByRole('table', { name: 'Head-to-head matches for selected filters' });
  const before = await history.locator('tbody tr').allTextContents();
  expect(before).toHaveLength(3);
  await page.getByRole('button', { name: 'Swap players', exact: true }).click();
  await expect(page.getByLabel('Primary player', { exact: true })).toHaveValue('p2');
  await expect(page.getByLabel('Compare with', { exact: true })).toHaveValue('p1');
  await expect(page.getByRole('table', { name: 'Match history for selected filters' }).locator('tbody tr')).toHaveCount(5);
  const reverse = await get<HeadToHead>(request, `/api/head-to-head?player_a_id=p2&player_b_id=p1&${seedRange}`);
  expect([reverse.matches, reverse.player_a_wins, reverse.player_b_wins]).toEqual([3, 1, 2]);
  expect(reverse.history).toEqual(forward.history);
  await expect.poll(() => history.locator('tbody tr').allTextContents()).toEqual(before);
  await expect(region.locator('.head-score > div').first()).toContainText('Eli Mercer');
  await expect(region.locator('.head-score > div').first().locator('strong')).toHaveText('1');
  await expect(region.locator('.head-score > div').last().locator('strong')).toHaveText('2');
  await expect(page.locator('.metrics article strong')).toHaveText(['5', '2', '3', '40%']);
});

test('half-open date and surface filters keep charts, tables and API statistics consistent', async ({ page, request }) => {
  await openWorkspace(page);
  await page.getByLabel('Start date', { exact: true }).fill('2026-10-20');
  await page.getByLabel('End date (exclusive)', { exact: true }).fill('2026-11-19');
  const matchTable = page.getByRole('table', { name: 'Match history for selected filters' });
  await expect(matchTable.locator('tbody tr')).toHaveCount(2);
  const stats = await get<Stats>(request, '/api/players/p1/stats?start=2026-10-20&end=2026-11-19');
  expect([stats.matches, stats.wins, stats.losses, stats.win_percentage]).toEqual([2, 1, 1, 50]);
  expect(stats.form.map(point => point.match_id)).toEqual(['m4', 'm5']);
  expect(stats.form.map(point => point.cumulative_wins)).toEqual([0, 1]);
  await expect(page.locator('.metrics article strong')).toHaveText(['2', '1', '1', '50%']);
  await page.getByText('View chronological form table', { exact: true }).click();
  const formTable = page.getByRole('table', { name: 'Chronological form for selected filters' });
  await expect(formTable.locator('tbody tr')).toHaveCount(2);
  await expect(formTable.locator('tbody tr').nth(0)).toContainText('Oct 20, 2026');
  await expect(formTable.locator('tbody tr').nth(0)).toContainText('0/1');
  await expect(formTable.locator('tbody tr').nth(1)).toContainText('Nov 3, 2026');
  await expect(formTable.locator('tbody tr').nth(1)).toContainText('1/2');
  await page.getByRole('button', { name: /cumulative win percentage 50%/ }).click();
  await expect(page.locator('.chart-detail')).toContainText('1/2 wins (50%)');
  const headToHead = await get<HeadToHead>(request, '/api/head-to-head?player_a_id=p1&player_b_id=p2&start=2026-10-20&end=2026-11-19');
  expect([headToHead.matches, headToHead.player_a_wins, headToHead.player_b_wins]).toEqual([1, 0, 1]);
  expect(headToHead.history.map(match => match.id)).toEqual(['m4']);
  await page.getByText('View head-to-head matches', { exact: true }).click();
  await expect(page.getByRole('table', { name: 'Head-to-head matches for selected filters' }).locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByLabel('Surface filter', { exact: true }).selectOption('hard');
  await expect(matchTable.locator('tbody tr')).toHaveCount(2);
  const hardStats = await get<Stats>(request, `/api/players/p1/stats?surface=hard&${seedRange}`);
  expect([hardStats.matches, hardStats.wins, hardStats.losses]).toEqual([2, 2, 0]);
  await expect(page.locator('.metrics article strong')).toHaveText(['2', '2', '0', '100%']);
  await page.getByText('View surface data table', { exact: true }).click();
  const surfaces = page.getByRole('table', { name: 'Surface performance for selected filters' });
  await expect(surfaces.locator('tbody tr')).toHaveCount(4);
  const hardRow = surfaces.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Hard', exact: true }) });
  await expect(hardRow).toContainText(/100(?:\.0+)?%/);
  expect(hardStats.surfaces.filter(item => item.surface !== 'hard').every(item => item.matches === 0)).toBe(true);
});

test('searchable selection exposes an empty player without invented statistics', async ({ page, request }) => {
  await openWorkspace(page);
  await page.getByLabel('Search players', { exact: true }).fill('Alex');
  await page.getByLabel('Primary player', { exact: true }).selectOption('p5');
  const overview = page.getByRole('region', { name: 'Player overview', exact: true });
  await expect(overview).toContainText('Alex River');
  await expect(overview).toContainText(/No matches/i);
  await expect(page.locator('#matches')).toContainText(/No matches/i);
  const stats = await get<Stats>(request, `/api/players/p5/stats?${seedRange}`);
  expect(stats).toMatchObject({ matches: 0, wins: 0, losses: 0, win_percentage: null, form: [] });
  expect(stats.surfaces.every(item => item.matches === 0)).toBe(true);
  await expect(overview).not.toContainText(/NaN|Infinity/);
  await page.getByLabel('Search players', { exact: true }).fill('');
  await page.getByLabel('Primary player', { exact: true }).selectOption('p1');
  await expect(overview).toContainText('Maya Rowan');
  await expect(page.locator('.metrics article strong')).toHaveText(['5', '3', '2', '60%']);
});

test('a failed real request recovers through retry', async ({ page }) => {
  await page.route('**/api/players/*/stats**', route => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute('**/api/players/*/stats**');
  await page.getByRole('button', { name: /Retry/i }).click();
  await expect(page.getByRole('table', { name: 'Match history for selected filters' }).locator('tbody tr')).toHaveCount(5);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const width of [375, 768, 1440]) {
  test(`real responsive application, keyboard, accessibility and screenshot at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 1100 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await openWorkspace(page);
    expect((await get<Match[]>(request, '/api/matches')).map(match => match.id).sort()).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Add match', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByLabel('Tournament', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(errors).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await mkdir(resolve('../docs/screenshots'), { recursive: true });
    await page.screenshot({ path: resolve(`../docs/screenshots/tennis-${width}.png`), fullPage: true });
  });
}
