import { describe, expect, it } from 'vitest';
import { buildAlerts, getNextMatches, type AlertMatch } from './alerts';

const game = (match_number: number, extra: Partial<AlertMatch> = {}): AlertMatch => ({
  id: `m${match_number}`, match_number, status: 'pending', team1_id: `a${match_number}`, team2_id: `b${match_number}`, ...extra,
});
const games = (statuses: Record<number, AlertMatch['status']>, total = 14) =>
  Array.from({ length: total }, (_, i) => game(i + 1, { status: statuses[i + 1] ?? 'pending' }));
const numbers = (matches: AlertMatch[]) => matches.map((match) => match.match_number);

describe('getNextMatches', () => {
  it('com os jogos 4 a 7 em 4 quadras, avisa do 8 ao 11', () => {
    const matches = games({ 1: 'completed', 2: 'completed', 3: 'completed', 4: 'in_progress', 5: 'in_progress', 6: 'in_progress', 7: 'in_progress' });
    expect(numbers(getNextMatches(matches, 4))).toEqual([8, 9, 10, 11]);
  });

  it('segue a ordem dos jogos mesmo que cheguem embaralhados', () => {
    expect(numbers(getNextMatches(games({ 1: 'in_progress' }).reverse(), 2))).toEqual([2, 3]);
  });

  it('não avisa ninguém antes de a categoria começar', () => {
    expect(getNextMatches(games({}), 4)).toEqual([]);
  });

  it('jogo com dupla indefinida ocupa a vez, mas só é avisado quando as duas são conhecidas', () => {
    const matches = [game(1, { status: 'in_progress' }), game(2, { team2_id: null }), game(3), game(4)];
    expect(numbers(getNextMatches(matches, 2))).toEqual([3]);
  });

  it('não avisa ninguém com o aviso desligado', () => {
    expect(getNextMatches(games({ 1: 'in_progress' }), null)).toEqual([]);
  });
});

describe('buildAlerts', () => {
  const teams = [
    { id: 'a2', name: 'Ryan e Jorge', phones: ['5521900000001', '5521900000002'] },
    { id: 'b2', name: 'Ana e Bia', phones: [] },
  ];

  it('avisa os dois jogadores de cada dupla, com o adversário', () => {
    const alerts = buildAlerts([game(2)], teams, 'Iniciante');
    expect(alerts.slice(0, 2)).toEqual(['5521900000001', '5521900000002'].map((phone) => ({
      match_id: 'm2', team_id: 'a2', opponent_id: 'b2', phone, status: 'test',
      message: 'Fica ligado, Ryan e Jorge! O jogo de vocês é o da próxima rodada: Iniciante, jogo 2, contra Ana e Bia.',
    })));
  });

  it('registra a dupla sem WhatsApp para alguém avisar pessoalmente', () => {
    expect(buildAlerts([game(2)], teams, 'Iniciante')[2]).toMatchObject({ team_id: 'b2', phone: '', status: 'no_phone' });
  });

  it('manda uma vez só quando os dois jogadores usam o mesmo número', () => {
    const shared = [{ ...teams[0], phones: ['5521900000001', '5521900000001'] }, teams[1]];
    expect(buildAlerts([game(2)], shared, 'Iniciante').filter((alert) => alert.team_id === 'a2')).toHaveLength(1);
  });
});
