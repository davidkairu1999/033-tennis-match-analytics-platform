import { useEffect, useState } from 'react';
import { api, messageFor, surfaceLabels } from './api';
import type { Filters, HeadToHead, Match, Player, Stats, Surface } from './api';
import { dateLabel, initials, percentageLabel, shortDate } from './format';
import Dialog from './Dialog';
import MatchForm from './MatchForm';

type Data = { players: Player[]; primary: Stats; comparison: Stats; headToHead: HeadToHead; matches: Match[] };
const initialFilters: Filters = { start: '2026-10-01', end: '2026-12-01', surface: '' };

function CourtIcon() {
  return <svg width="25" height="25" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 3h20v24H5z M5 15h20 M9 3v24 M21 3v24 M9 9h12 M9 21h12 M15 9v12" /></svg>;
}

function PlayerCard({ stats, side }: { stats: Stats; side: 'primary' | 'comparison' }) {
  return <article className={`player-card ${side}`}>
    <div className="player-card-top"><span className="player-avatar" aria-hidden="true">{initials(stats.player.name)}</span><div><p className="eyebrow">{side === 'primary' ? 'PRIMARY PLAYER' : 'COMPARISON PLAYER'}</p><h3>{stats.player.name}</h3><p className="hand">{stats.player.hand === 'right' ? 'Right-handed' : 'Left-handed'} · Fictional player</p></div></div>
    <p className="player-bio">{stats.player.bio}</p>
    <dl className="player-record"><div><dt>Record</dt><dd>{stats.wins} W <span>–</span> {stats.losses} L</dd></div><div><dt>Win percentage</dt><dd className={stats.win_percentage === null ? 'empty-percentage' : ''}>{percentageLabel(stats.win_percentage)}</dd></div></dl>
  </article>;
}

function HeadToHeadPanel({ data }: { data: HeadToHead }) {
  return <section className="panel head-to-head" aria-labelledby="head-to-head-title">
    <div className="section-heading"><div><p className="eyebrow">ACROSS THE NET</p><h2 id="head-to-head-title">Head-to-head</h2></div><span className="pill">{data.matches} meetings</span></div>
    <div className="head-score"><div><span>{data.player_a.name}</span><strong>{data.player_a_wins}</strong><small>{percentageLabel(data.player_a_win_percentage)}</small></div><span className="versus">VS</span><div><span>{data.player_b.name}</span><strong>{data.player_b_wins}</strong><small>{percentageLabel(data.player_b_win_percentage)}</small></div></div>
    <div className="head-bar" aria-hidden="true"><span style={{ width: `${data.matches ? data.player_a_wins / data.matches * 100 : 50}%` }} /><span style={{ width: `${data.matches ? data.player_b_wins / data.matches * 100 : 50}%` }} /></div>
    <p className="small muted">{data.matches ? `Win percentage uses these ${data.matches} head-to-head meetings only.` : 'No meetings in the selected date and surface filters.'}</p>
    <details><summary>View head-to-head matches</summary><div className="table-scroll" role="region" aria-label="Head-to-head match data" tabIndex={0}><table className="compact-table"><caption className="sr-only">Head-to-head matches for selected filters</caption><thead><tr><th scope="col">Date</th><th scope="col">Surface</th><th scope="col">Winner</th></tr></thead><tbody>{data.history.map(match => <tr key={match.id}><th scope="row">{dateLabel(match.played_on)}</th><td>{surfaceLabels[match.surface]}</td><td>{match.winner_name}</td></tr>)}</tbody></table></div></details>
  </section>;
}

function SurfacePanel({ stats }: { stats: Stats }) {
  return <section className="panel surface-panel" aria-labelledby="surface-title"><div className="section-heading"><div><p className="eyebrow">EVERY COURT COUNTS</p><h2 id="surface-title">Surface performance</h2></div><span className="small muted">{stats.player.name}</span></div>
    <div className="surface-list">{stats.surfaces.map(row => <article className="surface-row" key={row.surface}><div className="surface-label"><span><i className={`surface-dot ${row.surface}`} />{surfaceLabels[row.surface]}</span><strong>{percentageLabel(row.win_percentage)}</strong></div><div className="surface-track" aria-hidden="true"><span className={row.surface} style={{ width: `${row.win_percentage ?? 0}%` }} /></div><p>{row.wins} wins · {row.losses} losses · {row.matches} matches</p></article>)}</div>
    <p className="small muted">Wins ÷ matches on each surface, within the selected filters.</p>
    <details><summary>View surface data table</summary><div className="table-scroll" role="region" aria-label="Surface performance data" tabIndex={0}><table className="compact-table"><caption className="sr-only">Surface performance for selected filters</caption><thead><tr><th scope="col">Surface</th><th scope="col">Matches</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Win %</th></tr></thead><tbody>{stats.surfaces.map(row => <tr key={row.surface}><th scope="row">{surfaceLabels[row.surface]}</th><td>{row.matches}</td><td>{row.wins}</td><td>{row.losses}</td><td>{percentageLabel(row.win_percentage)}</td></tr>)}</tbody></table></div></details>
  </section>;
}

function FormPanel({ stats }: { stats: Stats }) {
  const [selected, setSelected] = useState('');
  const point = stats.form.find(item => item.match_id === selected);
  return <section className="panel form-panel" aria-labelledby="form-title"><div className="section-heading"><div><p className="eyebrow">ONE MATCH AT A TIME</p><h2 id="form-title">Chronological form</h2></div><div className="legend"><span><i className="win" />Win</span><span><i className="loss" />Loss</span></div></div>
    <p className="small muted">{stats.player.name} · Cumulative win percentage within selected filters. Oldest match first.</p>
    {stats.form.length ? <><div className="form-chart" aria-label="Chronological match form">{stats.form.map(item => <button key={item.match_id} className={`form-point ${item.result}`} aria-pressed={selected === item.match_id} onClick={() => setSelected(item.match_id)}><span className="form-column" aria-hidden="true"><span style={{ height: `${Math.max(3, item.cumulative_win_percentage)}%` }} /></span><span className="result-letter">{item.result === 'win' ? 'W' : 'L'}</span>{' '}<span className="form-date">{shortDate(item.played_on)}</span><span className="sr-only">{` ${item.result}, against ${item.opponent_name}, cumulative win percentage ${item.cumulative_win_percentage}%`}</span></button>)}</div><p className="chart-detail" aria-live="polite">{point ? `${dateLabel(point.played_on)} · ${point.result === 'win' ? 'Win' : 'Loss'} against ${point.opponent_name} · ${point.cumulative_wins}/${point.cumulative_matches} wins (${point.cumulative_win_percentage}%)` : 'Select a match to inspect its result and exact cumulative record.'}</p></> : <div className="empty"><strong>No matches</strong><p>No form history exists for this player in the selected filters.</p></div>}
    <details><summary>View chronological form table</summary><div className="table-scroll" role="region" aria-label="Chronological form data" tabIndex={0}><table className="compact-table"><caption className="sr-only">Chronological form for selected filters</caption><thead><tr><th scope="col">Date</th><th scope="col">Opponent</th><th scope="col">Result</th><th scope="col">Cumulative record</th><th scope="col">Win %</th></tr></thead><tbody>{stats.form.map(item => <tr key={item.match_id}><th scope="row">{dateLabel(item.played_on)}</th><td>{item.opponent_name}</td><td>{item.result === 'win' ? 'Win' : 'Loss'}</td><td>{item.cumulative_wins}/{item.cumulative_matches}</td><td>{item.cumulative_win_percentage}%</td></tr>)}</tbody></table></div></details>
  </section>;
}

export default function App() {
  const [primary, setPrimary] = useState('p1');
  const [comparison, setComparison] = useState('p2');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<Match | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const invalidRange = Boolean(filters.start && filters.end && filters.start >= filters.end);
  useEffect(() => {
    if (invalidRange) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true); setError('');
    Promise.all([api.players(controller.signal), api.stats(primary, filters, controller.signal), api.stats(comparison, filters, controller.signal), api.headToHead(primary, comparison, filters, controller.signal), api.matches(primary, filters, controller.signal)])
      .then(([players, primaryStats, comparisonStats, headToHead, matches]) => { if (!controller.signal.aborted) setData({ players, primary: primaryStats, comparison: comparisonStats, headToHead, matches }); })
      .catch(caught => { if (!controller.signal.aborted) setError(messageFor(caught)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [primary, comparison, filters, version, invalidRange]);
  const matchingPlayers = (data?.players ?? []).filter(p => `${p.name} ${p.bio}`.toLocaleLowerCase('en-US').includes(query.trim().toLocaleLowerCase('en-US')));
  function playerOptions(current: string) { return (data?.players ?? []).filter(p => p.id === current || matchingPlayers.some(match => match.id === p.id)); }
  function choosePrimary(id: string) { if (id === comparison) setComparison(primary); setPrimary(id); }
  function chooseComparison(id: string) { if (id === primary) setPrimary(comparison); setComparison(id); }
  function refresh(message: string) { setNotice(message); setVersion(v => v + 1); }
  async function remove() {
    if (!deleting) return;
    setBusy(true); setDeleteError('');
    try { await api.deleteMatch(deleting.id); setDeleting(null); refresh('Match deleted.'); }
    catch (caught) { setDeleteError(messageFor(caught)); }
    finally { setBusy(false); }
  }
  const filtered = filters.start !== initialFilters.start || filters.end !== initialFilters.end || Boolean(filters.surface) || Boolean(query);
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header"><div className="header-inner"><a className="brand" href="#overview"><span className="brand-mark"><CourtIcon /></span>baseline<span className="brand-dot">.</span></a><nav aria-label="Main navigation"><a className="active" href="#overview">Overview</a><a href="#comparison">Player comparison</a><a href="#matches">Match history</a></nav><span className="dataset-label">Fictional dataset</span></div></header>
    <main id="main"><section id="overview" className="hero"><div><p className="eyebrow">SEE THE GAME MORE CLEARLY</p><h1>Every match tells a story.</h1><p>Explore player performance, court by court and match by match.</p></div><button onClick={() => setEditor('new')} disabled={!data}><span aria-hidden="true">+</span> Add match</button><div className="court-art" aria-hidden="true"><i /><i /><i /></div></section>
      <section className="controls" aria-label="Player and match filters"><div className="player-selectors"><label>Search players<input type="search" maxLength={120} placeholder="Name or profile…" value={query} onChange={e => setQuery(e.target.value)} /></label><label>Primary player<select aria-label="Primary player" value={primary} onChange={e => choosePrimary(e.target.value)}>{playerOptions(primary).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="swap-button secondary" onClick={() => { setPrimary(comparison); setComparison(primary); }} disabled={!data}>Swap players</button><label>Compare with<select aria-label="Compare with" value={comparison} onChange={e => chooseComparison(e.target.value)}>{playerOptions(comparison).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
        {query && <p className="search-count" role="status">{matchingPlayers.length ? `${matchingPlayers.length} matching players. Current selections remain available.` : 'No players match. Clear search to see every player.'}</p>}
        <div className="date-filters"><label>Start date<input type="date" value={filters.start} onChange={e => setFilters({ ...filters, start: e.target.value })} /></label><label>End date (exclusive)<input type="date" value={filters.end} onChange={e => setFilters({ ...filters, end: e.target.value })} /></label><label>Surface filter<select aria-label="Surface filter" value={filters.surface} onChange={e => setFilters({ ...filters, surface: e.target.value as Surface | '' })}><option value="">All surfaces</option>{Object.entries(surfaceLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label><button className="text-button" disabled={!filtered} onClick={() => { setFilters(initialFilters); setQuery(''); }}>Clear filters</button></div>
        <p className="filter-note">Start included, end excluded. All statistics and match tables use these date and surface filters.</p>
      </section>
      {invalidRange && <p role="alert" className="error">End date must be after the start date.</p>}
      <div className="status-line" role="status" aria-live="polite">{loading ? 'Loading player and match records…' : notice}</div>
      {error && <div role="alert" className="error error-panel"><strong>We couldn’t load the match workspace.</strong><p>{error}</p><button className="secondary" onClick={() => setVersion(v => v + 1)}>Retry loading</button></div>}
      {data && !error && !invalidRange && <div className={loading ? 'data-content refreshing' : 'data-content'} aria-busy={loading} inert={loading}>
        <section id="comparison" className="player-overview" aria-labelledby="overview-title"><div className="section-heading"><div><p className="eyebrow">THE PLAYERS</p><h2 id="overview-title">Player overview</h2></div><span className="small muted">Singles · Synthetic match records</span></div><div className="player-grid"><PlayerCard stats={data.primary} side="primary" /><PlayerCard stats={data.comparison} side="comparison" /></div><div className="metrics" aria-label="Primary player statistics"><article><span>Matches played</span><strong>{data.primary.matches}</strong><small>{data.primary.player.name}</small></article><article><span>Wins</span><strong>{data.primary.wins}</strong><small>Recorded match victories</small></article><article><span>Losses</span><strong>{data.primary.losses}</strong><small>Recorded match defeats</small></article><article><span>Win percentage</span><strong className={data.primary.win_percentage === null ? 'empty-percentage' : ''}>{percentageLabel(data.primary.win_percentage)}</strong><small>Wins ÷ {data.primary.matches} matches in this range</small></article></div></section>
        <div className="analysis-grid"><div className="analysis-main"><FormPanel stats={data.primary} /><HeadToHeadPanel data={data.headToHead} /></div><SurfacePanel stats={data.primary} /></div>
        <section id="matches" className="panel match-history" aria-labelledby="history-title"><div className="section-heading"><div><p className="eyebrow">THE MATCH RECORD</p><h2 id="history-title">Match history <span className="count">{data.matches.length}</span></h2></div><span className="small muted">{data.primary.player.name} · Most recent first</span></div>
          {data.matches.length === 0 && <div className="empty"><strong>No matches recorded in this range</strong><p>Choose another player or filter, or add a fictional match.</p></div>}
          <div className="table-scroll" role="region" aria-label="Match history table" tabIndex={0}><table><caption className="sr-only">Match history for selected filters</caption><thead><tr><th scope="col">Date &amp; tournament</th><th scope="col">Players</th><th scope="col">Surface</th><th scope="col">Winner</th><th scope="col">Actions</th></tr></thead><tbody>{data.matches.map(match => <tr key={match.id}><th scope="row"><strong>{match.tournament}</strong><span className="table-date">{dateLabel(match.played_on)}</span></th><td className="opponents">{match.player_a_name}<span>vs</span>{match.player_b_name}</td><td><span className={`surface-tag ${match.surface}`}>{surfaceLabels[match.surface]}</span></td><td><span className={`winner-label ${match.winner_id === primary ? 'primary-win' : ''}`}>{match.winner_name}</span></td><td><div className="row-actions"><button className="text-button" aria-label={`Edit match ${match.id}`} onClick={() => setEditor(match)}>Edit</button><button className="text-button danger-text" aria-label={`Delete match ${match.id}`} onClick={() => { setDeleteError(''); setDeleting(match); }}>Delete</button></div></td></tr>)}</tbody></table></div>
        </section>
      </div>}
      <footer><span>Fictional players. Historical match analysis only.</span><span>Project 033 · Tennis Match Analytics Platform</span></footer>
    </main>
    {editor && data && <Dialog title={editor === 'new' ? 'Add match' : 'Edit match'} busy={busy} onClose={() => setEditor(null)}><MatchForm players={data.players} match={editor === 'new' ? undefined : editor} onBusyChange={setBusy} onCancel={() => setEditor(null)} onSaved={() => { setEditor(null); refresh(editor === 'new' ? 'Match added.' : 'Match updated.'); }} /></Dialog>}
    {deleting && <Dialog title="Delete match?" busy={busy} onClose={() => setDeleting(null)}><p>Delete {deleting.player_a_name} vs {deleting.player_b_name} at {deleting.tournament} on {dateLabel(deleting.played_on)}? Statistics will be recalculated from the remaining records.</p>{deleteError && <p className="error" role="alert">{deleteError}</p>}<div className="form-actions"><button className="secondary" disabled={busy} onClick={() => setDeleting(null)}>Keep match</button><button className="danger" disabled={busy} onClick={() => void remove()}>{busy ? 'Deleting…' : 'Confirm deletion'}</button></div></Dialog>}
  </div>;
}
