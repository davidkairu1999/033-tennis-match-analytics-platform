import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { api, surfaces } from './api';
import type { HeadToHead, Match, Player, Stats } from './api';

vi.mock('./api', async original => {
  const actual = await original<typeof import('./api')>();
  return { ...actual, api: Object.fromEntries(Object.keys(actual.api).map(key => [key, vi.fn()])) };
});
const maya: Player = { id: 'p1', name: 'Maya Rowan', hand: 'right', bio: 'Fictional baseline player.', created_at: '2026-12-01T12:00:00Z' };
const eli: Player = { ...maya, id: 'p2', name: 'Eli Mercer', hand: 'left' };
const alex: Player = { ...maya, id: 'p5', name: 'Alex River', bio: 'Fictional newcomer.' };
const match: Match = { id: 'm1', player_a_id: 'p1', player_b_id: 'p2', winner_id: 'p1', player_a_name: maya.name, player_b_name: eli.name, winner_name: maya.name, played_on: '2026-10-02', tournament: 'Synthetic Open', surface: 'hard', created_at: maya.created_at, updated_at: maya.created_at };
const stats: Stats = { player: maya, matches: 1, wins: 1, losses: 0, win_percentage: 100, surfaces: surfaces.map(surface => ({ surface, matches: surface === 'hard' ? 1 : 0, wins: surface === 'hard' ? 1 : 0, losses: 0, win_percentage: surface === 'hard' ? 100 : null })), form: [{ match_id: 'm1', played_on: match.played_on, opponent_id: 'p2', opponent_name: eli.name, result: 'win', surface: 'hard', tournament: match.tournament, cumulative_matches: 1, cumulative_wins: 1, cumulative_win_percentage: 100 }] };
const headToHead: HeadToHead = { player_a: maya, player_b: eli, matches: 1, player_a_wins: 1, player_b_wins: 0, player_a_win_percentage: 100, player_b_win_percentage: 0, history: [match] };
beforeEach(() => {
  vi.resetAllMocks(); vi.mocked(api.players).mockResolvedValue([maya, eli, alex]); vi.mocked(api.matches).mockResolvedValue([match]);
  vi.mocked(api.stats).mockImplementation(async id => id === 'p1' ? stats : id === 'p2' ? { ...stats, player: eli, wins: 0, losses: 1, win_percentage: 0 } : { ...stats, player: alex, matches: 0, wins: 0, losses: 0, win_percentage: null, form: [] });
  vi.mocked(api.headToHead).mockResolvedValue(headToHead); vi.mocked(api.saveMatch).mockResolvedValue(match); vi.mocked(api.deleteMatch).mockResolvedValue(undefined);
});
async function loaded() { render(<App />); await screen.findByRole('button', { name: 'Edit match m1' }); }

describe('Baseline workspace', () => {
  it('renders profiles and exact chart/table alternatives from server records', async () => {
    await loaded(); const user = userEvent.setup(); expect(screen.getByText('Right-handed · Fictional player')).toBeInTheDocument(); expect(screen.getByText('Left-handed · Fictional player')).toBeInTheDocument();
    await user.click(screen.getByText('View surface data table')); expect(screen.getByRole('table', { name: 'Surface performance for selected filters' })).toBeInTheDocument();
    await user.click(screen.getByText('View chronological form table')); expect(screen.getByRole('table', { name: 'Chronological form for selected filters' })).toBeInTheDocument();
    await user.click(screen.getByText('View head-to-head matches')); expect(screen.getByRole('table', { name: 'Head-to-head matches for selected filters' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /W.*Oct 2/ })); expect(screen.getByText('Oct 2, 2026 · Win against Eli Mercer · 1/1 wins (100%)')).toBeInTheDocument();
  });
  it('swaps comparison order while preserving the shared filters', async () => {
    await loaded(); await userEvent.click(screen.getByRole('button', { name: 'Swap players' })); await waitFor(() => expect(api.headToHead).toHaveBeenLastCalledWith('p2', 'p1', { start: '2026-10-01', end: '2026-12-01', surface: '' }, expect.any(AbortSignal)));
    expect(screen.getByLabelText('Primary player')).toHaveValue('p2'); expect(screen.getByLabelText('Compare with')).toHaveValue('p1');
  });
  it('searches server profiles, retains selections and avoids same-player comparison', async () => {
    await loaded(); const user = userEvent.setup(); await user.type(screen.getByLabelText('Search players'), 'Alex'); expect(screen.getByText('1 matching players. Current selections remain available.')).toBeInTheDocument(); await user.selectOptions(screen.getByLabelText('Primary player'), 'p5'); await waitFor(() => expect(api.stats).toHaveBeenCalledWith('p5', expect.any(Object), expect.any(AbortSignal)));
    await user.clear(screen.getByLabelText('Search players')); await user.selectOptions(screen.getByLabelText('Compare with'), 'p5'); expect(screen.getByLabelText('Primary player')).toHaveValue('p2'); expect(screen.getByLabelText('Compare with')).toHaveValue('p5');
    await user.selectOptions(screen.getByLabelText('Primary player'), 'p5'); expect(screen.getByLabelText('Compare with')).toHaveValue('p2');
    await user.type(screen.getByLabelText('Search players'), 'Unmatched'); expect(screen.getByText('No players match. Clear search to see every player.')).toBeInTheDocument();
  });
  it('applies consistent half-open and surface filters and rejects reversed ranges', async () => {
    await loaded(); const user = userEvent.setup(); fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-20' } }); fireEvent.change(screen.getByLabelText('End date (exclusive)'), { target: { value: '2026-11-19' } }); await user.selectOptions(screen.getByLabelText('Surface filter'), 'grass');
    const filters = { start: '2026-10-20', end: '2026-11-19', surface: 'grass' }; await waitFor(() => expect(api.matches).toHaveBeenLastCalledWith('p1', filters, expect.any(AbortSignal))); expect(api.headToHead).toHaveBeenLastCalledWith('p1', 'p2', filters, expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('End date (exclusive)'), { target: { value: '2026-10-01' } }); expect(await screen.findByRole('alert')).toHaveTextContent('End date must be after'); await user.click(screen.getByRole('button', { name: 'Clear filters' })); await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('adds a match with participant-only winners and exact persisted values', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add match' })); const form = within(screen.getByRole('dialog')); await user.type(form.getByLabelText('Tournament'), ' Browser Invitational '); await user.selectOptions(form.getByLabelText('Player one'), 'p5'); await user.selectOptions(form.getByLabelText('Player two'), 'p1'); await user.selectOptions(form.getByLabelText('Winner'), 'p1'); await user.selectOptions(form.getByLabelText('Surface', { exact: true }), 'clay'); fireEvent.change(form.getByLabelText('Match date'), { target: { value: '2026-11-25' } }); await user.click(form.getByRole('button', { name: 'Save match' }));
    await waitFor(() => expect(api.saveMatch).toHaveBeenCalledWith({ player_a_id: 'p5', player_b_id: 'p1', winner_id: 'p1', tournament: 'Browser Invitational', surface: 'clay', played_on: '2026-11-25' }, undefined)); expect(await screen.findByText('Match added.')).toBeInTheDocument();
  });
  it('rejects identical opponents and keeps drafts after save failures', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add match' })); const form = within(screen.getByRole('dialog')); await user.type(form.getByLabelText('Tournament'), 'Draft event'); await user.selectOptions(form.getByLabelText('Player two'), 'p1'); await user.click(form.getByRole('button', { name: 'Save match' })); expect(await form.findByRole('alert')).toHaveTextContent('two different players'); expect(api.saveMatch).not.toHaveBeenCalled(); await user.selectOptions(form.getByLabelText('Player two'), 'p2'); vi.mocked(api.saveMatch).mockRejectedValueOnce(new Error('Save unavailable')); await user.click(form.getByRole('button', { name: 'Save match' })); expect(await form.findByRole('alert')).toHaveTextContent('Save unavailable'); expect(form.getByLabelText('Tournament')).toHaveValue('Draft event'); await user.click(form.getByRole('button', { name: 'Cancel' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('edits a match and requires confirmed deletion with failure recovery', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Edit match m1' })); let form = within(screen.getByRole('dialog')); expect(form.getByLabelText('Tournament')).toHaveValue('Synthetic Open'); await user.clear(form.getByLabelText('Tournament')); await user.type(form.getByLabelText('Tournament'), 'Updated Open'); await user.click(form.getByRole('button', { name: 'Save changes' })); await waitFor(() => expect(api.saveMatch).toHaveBeenCalledWith(expect.objectContaining({ tournament: 'Updated Open' }), 'm1'));
    await user.click(await screen.findByRole('button', { name: 'Delete match m1' })); expect(api.deleteMatch).not.toHaveBeenCalled(); await user.click(screen.getByRole('button', { name: 'Keep match' })); expect(api.deleteMatch).not.toHaveBeenCalled(); await user.click(screen.getByRole('button', { name: 'Delete match m1' })); form = within(screen.getByRole('dialog')); vi.mocked(api.deleteMatch).mockRejectedValueOnce(new Error('Delete failed')); await user.click(form.getByRole('button', { name: 'Confirm deletion' })); expect(await form.findByRole('alert')).toHaveTextContent('Delete failed'); await user.click(form.getByRole('button', { name: 'Confirm deletion' })); expect(await screen.findByText('Match deleted.')).toBeInTheDocument();
  });
  it('shows empty histories without invented statistics and recovers from network failure', async () => {
    vi.mocked(api.players).mockRejectedValueOnce(new Error('Offline')); vi.mocked(api.matches).mockResolvedValue([]); vi.mocked(api.stats).mockResolvedValue({ ...stats, player: alex, matches: 0, wins: 0, losses: 0, win_percentage: null, form: [] }); vi.mocked(api.headToHead).mockResolvedValue({ ...headToHead, matches: 0, player_a_wins: 0, player_b_wins: 0, player_a_win_percentage: null, player_b_win_percentage: null, history: [] }); render(<App />); expect(await screen.findByRole('alert')).toHaveTextContent('Offline'); await userEvent.click(screen.getByRole('button', { name: 'Retry loading' })); expect(await screen.findByText('No matches recorded in this range')).toBeInTheDocument(); expect(screen.getByText('No form history exists for this player in the selected filters.')).toBeInTheDocument(); expect(screen.getByText('No meetings in the selected date and surface filters.')).toBeInTheDocument();
  });
});
