import { normalizePhone } from '../_shared/phone.ts';

/** Dupla como vem da API de inscrições (projeto brothers-cup-admin). */
export interface RegisteredPair {
  inscricao_id: string;
  jogador1: string;
  jogador2: string | null;
  telefone1: string | null;
  telefone2: string | null;
}

export interface ExistingTeam {
  id: string;
  name: string;
  seed_position: number;
  inscricao_id: string | null;
}

export interface Contact {
  inscricao_id: string;
  phone: string | null;
  partner_phone: string | null;
}

export interface ImportPlan {
  newTeams: { name: string; seed_position: number; contact: Contact }[];
  contacts: (Contact & { team_id: string })[];
  renames: { id: string; name: string }[];
  /** Importadas antes, mas que não estão mais nas inscrições ativas. Ninguém é apagado. */
  missing: string[];
  /** Ficaram de fora porque a chave já foi gerada. */
  skipped: string[];
}

interface ImportInput {
  pairs: RegisteredPair[];
  teams: ExistingTeam[];
  numTeams: number;
  hasBracket: boolean;
}

const UNDEFINED_PARTNER = '(a definir)';

const pairName = (pair: RegisteredPair) => `${pair.jogador1} e ${pair.jogador2 ?? UNDEFINED_PARTNER}`;

const comparable = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Decide o que criar e atualizar para a categoria refletir as inscrições, sem tocar no banco. */
export function planImport({ pairs, teams, numTeams, hasBracket }: ImportInput): ImportPlan {
  const plan: ImportPlan = { newTeams: [], contacts: [], renames: [], missing: [], skipped: [] };
  const available = new Set(teams);
  let nextPosition = Math.max(0, ...teams.map((team) => team.seed_position)) + 1;

  // Primeiro quem já está ligado à inscrição; só depois a busca por nome, para não trocar homônimos
  const linked = new Map(teams.filter((team) => team.inscricao_id).map((team) => [team.inscricao_id, team]));
  linked.forEach((team) => available.delete(team));

  for (const pair of pairs) {
    const name = pairName(pair);
    const contact: Contact = {
      inscricao_id: pair.inscricao_id,
      phone: normalizePhone(pair.telefone1),
      partner_phone: normalizePhone(pair.telefone2),
    };
    const team = linked.get(pair.inscricao_id)
      ?? [...available].find((candidate) => comparable(candidate.name) === comparable(name));

    if (team) {
      available.delete(team);
      plan.contacts.push({ team_id: team.id, ...contact });
      if (team.name.includes(UNDEFINED_PARTNER) && team.name !== name) plan.renames.push({ id: team.id, name });
    } else if (hasBracket) {
      plan.skipped.push(name);
    } else {
      plan.newTeams.push({ name, seed_position: nextPosition++, contact });
    }
  }

  const active = new Set(pairs.map((pair) => pair.inscricao_id));
  plan.missing = teams.filter((team) => team.inscricao_id && !active.has(team.inscricao_id)).map((team) => team.name);

  const total = teams.length + plan.newTeams.length;
  if (plan.newTeams.length > 0 && total > numTeams) {
    throw new Error(`A categoria é de ${numTeams} duplas e ficaria com ${total} duplas`);
  }
  return plan;
}
