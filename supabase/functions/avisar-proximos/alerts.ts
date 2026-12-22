export interface AlertMatch {
  id: string;
  match_number: number;
  status: 'pending' | 'in_progress' | 'completed';
  team1_id: string | null;
  team2_id: string | null;
}

export interface AlertTeam {
  id: string;
  name: string;
  phones: string[];
}

export interface Alert {
  match_id: string;
  team_id: string;
  opponent_id: string;
  /** Vazio quando a dupla não tem WhatsApp */
  phone: string;
  status: 'test' | 'no_phone';
  message: string;
}

/**
 * Jogos da próxima rodada: os primeiros ainda não iniciados, um por quadra.
 * Quem espera adversário ocupa a vez e é avisado assim que as duas duplas forem conhecidas.
 */
export function getNextMatches(matches: AlertMatch[], courts: number | null): AlertMatch[] {
  const hasStarted = matches.some((match) => match.status !== 'pending');
  if (!courts || !hasStarted) return [];

  return matches
    .filter((match) => match.status === 'pending')
    .sort((a, b) => a.match_number - b.match_number)
    .slice(0, courts)
    .filter((match) => match.team1_id && match.team2_id);
}

/** Um aviso por telefone. Dupla sem telefone gera um registro para ser avisada pessoalmente. */
export function buildAlerts(matches: AlertMatch[], teams: AlertTeam[], categoryName: string): Alert[] {
  const teamById = new Map(teams.map((team) => [team.id, team]));

  return matches.flatMap((match) =>
    [[match.team1_id, match.team2_id], [match.team2_id, match.team1_id]].flatMap(([teamId, opponentId]) => {
      const team = teamById.get(teamId!)!;
      const opponent = teamById.get(opponentId!)!;
      const phones = team.phones.length > 0 ? [...new Set(team.phones)] : [''];
      return phones.map((phone): Alert => ({
        match_id: match.id,
        team_id: team.id,
        opponent_id: opponent.id,
        phone,
        status: phone ? 'test' : 'no_phone',
        message: `Fica ligado, ${team.name}! O jogo de vocês é o da próxima rodada: ${categoryName}, jogo ${match.match_number}, contra ${opponent.name}.`,
      }));
    })
  );
}
