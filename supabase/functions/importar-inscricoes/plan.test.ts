import { describe, expect, it } from 'vitest';
import { planImport } from './plan';

const pair = (id: string, jogador1: string, jogador2: string | null = 'Par', extra = {}) => ({
  inscricao_id: id, jogador1, jogador2, telefone1: '21999990001', telefone2: '21999990002', ...extra,
});
const base = { pairs: [], teams: [], numTeams: 8, hasBracket: false };

describe('planImport', () => {
  it('cria as duplas novas depois das que já existem', () => {
    const plan = planImport({
      ...base,
      teams: [{ id: 't1', name: 'Manual', seed_position: 1, inscricao_id: null }],
      pairs: [pair('i1', 'Ryan', 'Jorge')],
    });
    expect(plan.newTeams).toEqual([
      { name: 'Ryan e Jorge', seed_position: 2, contact: { inscricao_id: 'i1', phone: '5521999990001', partner_phone: '5521999990002' } },
    ]);
  });

  it('não duplica ao importar de novo e atualiza os telefones', () => {
    const plan = planImport({
      ...base, teams: [{ id: 't1', name: 'Ryan e Jorge', seed_position: 1, inscricao_id: 'i1' }], pairs: [pair('i1', 'Ryan', 'Jorge')],
    });
    expect(plan.newTeams).toEqual([]);
    expect(plan.contacts).toEqual([{ team_id: 't1', inscricao_id: 'i1', phone: '5521999990001', partner_phone: '5521999990002' }]);
  });

  it('liga pelo nome a dupla que foi cadastrada à mão', () => {
    const plan = planImport({
      ...base, teams: [{ id: 't1', name: 'joão E  Zé', seed_position: 1, inscricao_id: null }], pairs: [pair('i1', 'Joao', 'Ze')],
    });
    expect(plan.newTeams).toEqual([]);
    expect(plan.contacts[0].team_id).toBe('t1');
  });

  it('completa o nome quando a dupla deixa de estar a definir', () => {
    const first = planImport({ ...base, pairs: [pair('i1', 'Ryan', null)] });
    expect(first.newTeams[0].name).toBe('Ryan e (a definir)');
    const again = planImport({
      ...base, teams: [{ id: 't1', name: 'Ryan e (a definir)', seed_position: 1, inscricao_id: 'i1' }], pairs: [pair('i1', 'Ryan', 'Jorge')],
    });
    expect(again.renames).toEqual([{ id: 't1', name: 'Ryan e Jorge' }]);
  });

  it('respeita o nome que o admin editou na tabela', () => {
    const plan = planImport({
      ...base, teams: [{ id: 't1', name: 'Ryanzinho e Jorge', seed_position: 1, inscricao_id: 'i1' }], pairs: [pair('i1', 'Ryan', 'Jorge')],
    });
    expect(plan.renames).toEqual([]);
  });

  it('avisa quais duplas importadas saíram das inscrições, sem apagar', () => {
    const plan = planImport({ ...base, teams: [{ id: 't1', name: 'Saiu e Foi', seed_position: 1, inscricao_id: 'i9' }] });
    expect(plan.missing).toEqual(['Saiu e Foi']);
  });

  it('recusa quando não cabem todas as duplas', () => {
    const pairs = Array.from({ length: 9 }, (_, i) => pair(`i${i}`, `J${i}`));
    expect(() => planImport({ ...base, pairs })).toThrow('9 duplas');
  });

  it('com a chave gerada, não acrescenta duplas e diz quais ficaram de fora', () => {
    const plan = planImport({ ...base, hasBracket: true, pairs: [pair('i1', 'Ryan', 'Jorge')] });
    expect(plan.newTeams).toEqual([]);
    expect(plan.skipped).toEqual(['Ryan e Jorge']);
  });
});
