import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, filterParams, messageFor } from './api';
import type { Match, MatchInput, Player, Stats } from './api';

const p1: Player = { id: 'p1', name: 'Maya Rowan', hand: 'right', bio: 'Fictional player', created_at: '2026-12-01T12:00:00Z' };
const p2: Player = { ...p1, id: 'p2', name: 'Eli Mercer', hand: 'left' };
const match: Match = { id: 'm1', player_a_id: 'p1', player_b_id: 'p2', winner_id: 'p1', player_a_name: p1.name, player_b_name: p2.name, winner_name: p1.name, played_on: '2026-10-02', tournament: 'Synthetic Open', surface: 'hard', created_at: p1.created_at, updated_at: p1.created_at };
const input: MatchInput = { player_a_id: 'p1', player_b_id: 'p2', winner_id: 'p1', played_on: '2026-10-02', tournament: 'Synthetic Open', surface: 'hard' };
const stats: Stats = { player: p1, matches: 1, wins: 1, losses: 0, win_percentage: 100, surfaces: [], form: [] };
const filters = { start: '2026-10-01', end: '2026-12-01', surface: 'hard' as const };
const fetcher = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => { fetcher.mockReset(); vi.stubGlobal('fetch', fetcher); });
afterEach(() => vi.unstubAllGlobals());

describe('tennis API contracts', () => {
  it('shares half-open and surface filters across match, stats and comparison requests', async () => {
    const headToHead = { player_a: p1, player_b: p2, matches: 1, player_a_wins: 1, player_b_wins: 0, player_a_win_percentage: 100, player_b_win_percentage: 0, history: [match] };
    fetcher.mockResolvedValueOnce(json([match])).mockResolvedValueOnce(json(stats)).mockResolvedValueOnce(json(headToHead));
    const signal = new AbortController().signal;
    await api.matches('p1', filters, signal); await api.stats('p1', filters, signal); await api.headToHead('p1', 'p2', filters, signal);
    expect(fetcher.mock.calls.map(call => call[0])).toEqual(['/api/matches?start=2026-10-01&end=2026-12-01&surface=hard&player_id=p1', '/api/players/p1/stats?start=2026-10-01&end=2026-12-01&surface=hard', '/api/head-to-head?start=2026-10-01&end=2026-12-01&surface=hard&player_a_id=p1&player_b_id=p2']);
    expect(fetcher.mock.calls[2][1]?.signal).toBe(signal); expect(filterParams({ start: '', end: '', surface: '' }).size).toBe(0);
  });
  it('encodes item identifiers and sends JSON mutation headers', async () => {
    fetcher.mockResolvedValueOnce(json(match)).mockResolvedValueOnce(json(match)).mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.saveMatch(input); await api.saveMatch(input, 'm/1'); await api.deleteMatch('m/1');
    expect(fetcher.mock.calls.map(call => call[1]?.method)).toEqual(['POST', 'PUT', 'DELETE']);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ body: JSON.stringify(input), headers: { 'X-Requested-With': 'Project100' } }); expect(fetcher.mock.calls[1][0]).toBe('/api/matches/m%2F1');
  });
  it('validates player profiles and preserves empty percentages as null', async () => {
    fetcher.mockResolvedValueOnce(json([p1, p2])).mockResolvedValueOnce(json({ ...stats, matches: 0, wins: 0, win_percentage: null }));
    expect(await api.players()).toEqual([p1, p2]); expect((await api.stats('p1', filters)).win_percentage).toBeNull();
  });
  it.each([{ ...match, winner_id: 'outside' }, { ...match, player_b_id: 'p1' }, { ...match, played_on: '2026-02-30' }, { ...match, surface: 'unknown' }])('rejects malformed match responses', async bad => {
    fetcher.mockResolvedValue(json([bad])); await expect(api.matches('p1', filters)).rejects.toThrow('unexpected data');
  });
  it.each([{ ...stats, matches: true }, { ...stats, losses: 3 }, { ...stats, win_percentage: 101 }, { ...stats, matches: 0, wins: 0, win_percentage: 0 }])('rejects inconsistent statistics and invented empty percentages', async bad => {
    fetcher.mockResolvedValue(json(bad)); await expect(api.stats('p1', filters)).rejects.toThrow('unexpected data');
  });
  it('handles validation, not-found and non-JSON failure responses', async () => {
    fetcher.mockResolvedValueOnce(json({ detail: 'Unknown player' }, 404)).mockResolvedValueOnce(json({ detail: [{ loc: ['body', 'winner_id'] }] }, 422)).mockResolvedValueOnce(new Response('offline', { status: 503 }));
    await expect(api.players()).rejects.toThrow('Unknown player'); await expect(api.players()).rejects.toThrow('Check the match values'); await expect(api.players()).rejects.toThrow('(503)');
    expect(messageFor(new Error('Offline'))).toBe('Offline'); expect(messageFor(null)).toContain('Unable to reach');
  });
});
