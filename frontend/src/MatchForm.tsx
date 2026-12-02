import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, messageFor, surfaceLabels, surfaces } from './api';
import type { Match, Player, Surface } from './api';

export default function MatchForm({ players, match, onSaved, onCancel, onBusyChange }: {
  players: Player[]; match?: Match; onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const [playerA, setPlayerA] = useState(match?.player_a_id ?? players[0]?.id ?? '');
  const [playerB, setPlayerB] = useState(match?.player_b_id ?? players[1]?.id ?? '');
  const [winner, setWinner] = useState(match?.winner_id ?? players[0]?.id ?? '');
  const [date, setDate] = useState(match?.played_on ?? '2026-11-28');
  const [tournament, setTournament] = useState(match?.tournament ?? '');
  const [surface, setSurface] = useState<Surface>(match?.surface ?? 'hard');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const competitors = players.filter(p => p.id === playerA || p.id === playerB);
  function changePlayer(which: 'a' | 'b', id: string) {
    if (which === 'a') { if (winner === playerA) setWinner(id); setPlayerA(id); }
    else { if (winner === playerB) setWinner(id); setPlayerB(id); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (playerA === playerB) { setError('Choose two different players.'); return; }
    if (winner !== playerA && winner !== playerB) { setError('The winner must be one of the match players.'); return; }
    setBusy(true); onBusyChange(true);
    try { await api.saveMatch({ player_a_id: playerA, player_b_id: playerB, winner_id: winner, played_on: date, tournament: tournament.trim(), surface }, match?.id); onSaved(); }
    catch (caught) { setError(messageFor(caught)); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <form className="entry-form" onSubmit={submit}>
    <p className="muted">Record a fictional singles result. The winner must be one of the two players.</p>
    <label>Tournament<input autoFocus required maxLength={120} value={tournament} onChange={e => setTournament(e.target.value)} placeholder="e.g. Harbor Invitational" /></label>
    <div className="form-grid"><label>Match date<input required type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label>Surface<select aria-label="Surface" value={surface} onChange={e => setSurface(e.target.value as Surface)}>{surfaces.map(s => <option key={s} value={s}>{surfaceLabels[s]}</option>)}</select></label></div>
    <div className="form-grid"><label>Player one<select aria-label="Player one" value={playerA} onChange={e => changePlayer('a', e.target.value)}>{players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Player two<select aria-label="Player two" value={playerB} onChange={e => changePlayer('b', e.target.value)}>{players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
    <label>Winner<select aria-label="Winner" value={winner} onChange={e => setWinner(e.target.value)}>{competitors.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel</button><button disabled={busy}>{busy ? 'Saving…' : match ? 'Save changes' : 'Save match'}</button></div>
  </form>;
}
