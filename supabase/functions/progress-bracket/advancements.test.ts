import { expect, it } from 'vitest';
import { getAdvancements } from './advancements';

const row = (match_number: number, extra = {}) => ({
  id: `j${match_number}`, match_number, team1_id: null, team2_id: null, winner_id: null,
  depends_on_match1: null, depends_on_match2: null, takes_winner_match1: null, takes_winner_match2: null, ...extra,
});
const played = row(1, { team1_id: 'a', team2_id: 'b', winner_id: 'b' });

it('avança vencedor e perdedor conforme o que está gravado nos jogos', () => {
  const next = row(5, { depends_on_match1: 1, takes_winner_match1: true, team2_id: 'c' });
  const losers = row(9, { depends_on_match2: 1, takes_winner_match2: false });
  expect(getAdvancements(played, [played, next, losers])).toEqual([
    { matchId: 'j5', update: { team1_id: 'b', status: 'pending' } },
    { matchId: 'j9', update: { team2_id: 'a' } },
  ]);
});

it('não mexe em jogos que não dependem do resultado', () => {
  expect(getAdvancements(played, [played, row(6, { depends_on_match1: 2, takes_winner_match1: true })])).toEqual([]);
});

it('trata dependência antiga sem indicação como vaga do vencedor', () => {
  expect(getAdvancements(played, [row(5, { depends_on_match1: 1 })])[0].update.team1_id).toBe('b');
});

it('recusa resultado cujo vencedor não está no jogo', () => {
  expect(() => getAdvancements({ ...played, winner_id: 'z' }, [])).toThrow();
});
