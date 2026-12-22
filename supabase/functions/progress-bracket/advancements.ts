export interface MatchRow {
  id: string;
  match_number: number;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
  depends_on_match1: number | null;
  depends_on_match2: number | null;
  takes_winner_match1: boolean | null;
  takes_winner_match2: boolean | null;
}

export interface Advancement {
  matchId: string;
  update: { team1_id?: string | null; team2_id?: string | null; status?: 'pending' };
}

/**
 * Diz quais jogos recebem o vencedor e o perdedor de um jogo encerrado.
 * Usa as dependências gravadas em cada jogo, então a categoria segue sempre a chave com que foi criada.
 */
export function getAdvancements(completed: MatchRow, matches: MatchRow[]): Advancement[] {
  const { winner_id: winner, team1_id: team1, team2_id: team2 } = completed;
  if (!winner || (winner !== team1 && winner !== team2)) {
    throw new Error(`Winner of match ${completed.match_number} is not one of its teams`);
  }
  const loser = winner === team1 ? team2 : team1;

  return matches.flatMap((match) => {
    const update: Advancement['update'] = {};
    if (match.depends_on_match1 === completed.match_number) {
      update.team1_id = match.takes_winner_match1 === false ? loser : winner;
    }
    if (match.depends_on_match2 === completed.match_number) {
      update.team2_id = match.takes_winner_match2 === false ? loser : winner;
    }
    if (!('team1_id' in update) && !('team2_id' in update)) return [];

    const next = { ...match, ...update };
    if (next.team1_id && next.team2_id) update.status = 'pending';
    return [{ matchId: match.id, update }];
  });
}
