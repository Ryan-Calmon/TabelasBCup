import { describe, expect, it } from 'vitest';
import { BRACKET_RULES, getDependenciesMap, type Source } from '../bracket-rules';

const SIZES = [8, 9, 12, 14, 15, 16, 17, 18, 19, 20, 24, 25, 32];
const sourcesOf = (size: number) => Object.values(BRACKET_RULES[size]).flat().filter((s): s is Source => s !== null);
const isLoser = (source?: Source) => source?.startsWith('L') ?? false;
const numberOf = (source: Source) => Number(source.slice(1));

/** Generates the played results and says whether two pairs meet twice before the semifinals. */
function rematchRate(size: number, runs = 4000) {
  let state = 12345;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const total = 2 * size - 2;
  let withRematch = 0;
  for (let run = 0; run < runs; run++) {
    const winners: number[] = [];
    const losers: number[] = [];
    const met = new Set<string>();
    let nextTeam = 1;
    let rematch = false;
    for (let game = 1; game <= total - 4; game++) {
      const [a, b] = [0, 1].map((slot) => {
        const source = BRACKET_RULES[size][game]?.[slot];
        if (!source) return nextTeam++;
        return (isLoser(source) ? losers : winners)[numberOf(source)];
      });
      const key = [a, b].sort((x, y) => x - y).join('-');
      if (met.has(key)) rematch = true;
      met.add(key);
      [winners[game], losers[game]] = random() < 0.5 ? [a, b] : [b, a];
    }
    if (rematch) withRematch++;
  }
  return (100 * withRematch) / runs;
}

describe.each(SIZES)('chave de %i duplas', (size) => {
  const total = 2 * size - 2;

  it('usa todo vencedor uma vez e todo perdedor no máximo uma vez', () => {
    const sources = sourcesOf(size);
    expect(new Set(sources).size).toBe(sources.length);
    for (let game = 1; game <= total - 2; game++) expect(sources).toContain(`W${game}`);
  });

  it('deixa exatamente uma vaga inicial por dupla', () => {
    expect(2 * total - sourcesOf(size).length).toBe(size);
  });

  it('só depende de jogos com número menor', () => {
    for (const [game, slots] of Object.entries(BRACKET_RULES[size])) {
      slots.forEach((source) => source && expect(numberOf(source)).toBeLessThan(Number(game)));
    }
  });

  it('dá uma segunda chance a quem perde fora das semis e finais', () => {
    const losers = sourcesOf(size).filter(isLoser).map(numberOf);
    const inLosersLane = (game: number): boolean =>
      (BRACKET_RULES[size][game] ?? []).some((s) => s && (isLoser(s) || inLosersLane(numberOf(s))));
    for (let game = 1; game <= total - 4; game++) expect(losers.includes(game)).toBe(!inLosersLane(game));
  });

  it('põe em sequência os perdedores que se enfrentam ao cair', () => {
    const pairs = Object.entries(BRACKET_RULES[size])
      .filter(([game, slots]) => Number(game) < total - 1 && slots.every(isLoser))
      .map(([, slots]) => (slots as Source[]).map(numberOf));
    expect(pairs[0]).toEqual([1, 2]);
    pairs.forEach(([first, second]) => expect(second).toBe(first + 1));
  });

  it('mantém baixa a chance de revanche antes da semi', () => {
    expect(rematchRate(size)).toBeLessThan(32);
  });
});

describe('getDependenciesMap', () => {
  it('traduz a regra para o formato gravado em cada jogo', () => {
    const deps = getDependenciesMap(12);
    expect(deps[9]).toEqual({ match1: 1, takesWinnerMatch1: false, match2: 2, takesWinnerMatch2: false });
    expect(deps[5]).toEqual({ match1: 1, takesWinnerMatch1: true });
    expect(deps[1]).toBeUndefined();
  });

  it('recusa tamanho sem chave cadastrada', () => {
    expect(() => getDependenciesMap(13)).toThrow('13 duplas');
  });
});
