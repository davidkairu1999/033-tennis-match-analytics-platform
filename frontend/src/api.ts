import { z } from 'zod';

export const surfaces = ['hard', 'clay', 'grass', 'indoor_hard'] as const;
export type Surface = (typeof surfaces)[number];
export const surfaceLabels: Record<Surface, string> = { hard: 'Hard', clay: 'Clay', grass: 'Grass', indoor_hard: 'Indoor hard' };
const count = z.number().int().safe().nonnegative();
const percentage = z.number().min(0).max(100);
const date = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const surface = z.enum(surfaces);
export const playerSchema = z.object({ id: z.string().min(1), name: z.string().min(1), hand: z.enum(['right', 'left']), bio: z.string(), created_at: timestamp });
export const matchSchema = z.object({
  id: z.string().min(1), player_a_id: z.string(), player_b_id: z.string(), winner_id: z.string(),
  player_a_name: z.string(), player_b_name: z.string(), winner_name: z.string(),
  played_on: date, tournament: z.string().min(1), surface, created_at: timestamp, updated_at: timestamp,
}).refine(match => match.player_a_id !== match.player_b_id && [match.player_a_id, match.player_b_id].includes(match.winner_id));
export const statsSchema = z.object({
  player: playerSchema, matches: count, wins: count, losses: count, win_percentage: percentage.nullable(),
  surfaces: z.array(z.object({ surface, matches: count, wins: count, losses: count, win_percentage: percentage.nullable() })),
  form: z.array(z.object({
    match_id: z.string(), played_on: date, opponent_id: z.string(), opponent_name: z.string(), result: z.enum(['win', 'loss']),
    surface, tournament: z.string(), cumulative_matches: count.positive(), cumulative_wins: count,
    cumulative_win_percentage: percentage,
  })),
}).refine(stats => stats.wins + stats.losses === stats.matches && (stats.matches === 0 ? stats.win_percentage === null : stats.win_percentage !== null));
export const headToHeadSchema = z.object({
  player_a: playerSchema, player_b: playerSchema, matches: count, player_a_wins: count, player_b_wins: count,
  player_a_win_percentage: percentage.nullable(), player_b_win_percentage: percentage.nullable(), history: z.array(matchSchema),
}).refine(result => result.player_a.id !== result.player_b.id && result.player_a_wins + result.player_b_wins === result.matches);
export type Player = z.infer<typeof playerSchema>;
export type Match = z.infer<typeof matchSchema>;
export type Stats = z.infer<typeof statsSchema>;
export type HeadToHead = z.infer<typeof headToHeadSchema>;
export type Filters = { start: string; end: string; surface: Surface | '' };
export type MatchInput = Pick<Match, 'player_a_id' | 'player_b_id' | 'winner_id' | 'played_on' | 'tournament' | 'surface'>;

function detailMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return;
  if (typeof body.detail === 'string') return body.detail;
  if (Array.isArray(body.detail)) return 'Check the match values and try again. Players must differ and dates must be valid.';
}
async function request<T>(path: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, { ...options, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Project100', ...options.headers } });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(detailMessage(body) ?? `The server could not complete this request (${response.status}). Please retry.`);
  }
  const data: unknown = response.status === 204 ? undefined : await response.json();
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new Error('The server returned unexpected data. Please retry.');
  return parsed.data;
}
export function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params;
}
export const api = {
  players: (signal?: AbortSignal) => request('/players', z.array(playerSchema), { signal }),
  matches: (playerId: string, filters: Filters, signal?: AbortSignal) => {
    const params = filterParams(filters); params.set('player_id', playerId);
    return request(`/matches?${params}`, z.array(matchSchema), { signal });
  },
  stats: (playerId: string, filters: Filters, signal?: AbortSignal) => request(`/players/${encodeURIComponent(playerId)}/stats?${filterParams(filters)}`, statsSchema, { signal }),
  headToHead: (primary: string, comparison: string, filters: Filters, signal?: AbortSignal) => {
    const params = filterParams(filters); params.set('player_a_id', primary); params.set('player_b_id', comparison);
    return request(`/head-to-head?${params}`, headToHeadSchema, { signal });
  },
  saveMatch: (input: MatchInput, id?: string) => request(`/matches${id ? `/${encodeURIComponent(id)}` : ''}`, matchSchema, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
  deleteMatch: (id: string) => request(`/matches/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE' }),
};
export const messageFor = (error: unknown): string => error instanceof Error ? error.message : 'Unable to reach the server. Please retry.';
