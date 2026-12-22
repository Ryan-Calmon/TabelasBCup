import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { planImport, type ExistingTeam } from './plan.ts';

type TeamRow = Omit<ExistingTeam, 'inscricao_id'> & { team_contacts: { inscricao_id: string | null } | null };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Consulta a API privada do site de inscrições. A chave fica só no servidor. */
async function fetchRegistrations(body: Record<string, string>) {
  const url = Deno.env.get('INSCRICOES_API_URL');
  const key = Deno.env.get('INSCRICOES_API_KEY');
  if (!url || !key) throw new Error('INSCRICOES_API_URL or INSCRICOES_API_KEY not configured');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Registrations API answered ${response.status}`);
  return response.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autorizado' }, 401);

    // Cliente com o login de quem chamou: a RLS garante que só admin lê telefones e grava duplas
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } }, auth: { autoRefreshToken: false, persistSession: false } }
    );
    const { data: role } = await supabase.from('user_roles').select('role').eq('role', 'admin').maybeSingle();
    if (!role) return json({ error: 'Acesso restrito a administradores' }, 403);

    const { category_id, etapa_id, categoria } = await req.json();
    if (!category_id) return json(await fetchRegistrations({}));
    if (!etapa_id || !categoria) return json({ error: 'Escolha a etapa e a categoria' }, 400);

    const [registrations, category, teams, firstMatch] = await Promise.all([
      fetchRegistrations({ etapa_id, categoria }),
      supabase.from('categories').select('num_teams').eq('id', category_id).single(),
      supabase.from('teams').select('id, name, seed_position, team_contacts(inscricao_id)').eq('category_id', category_id),
      supabase.from('matches').select('id').eq('category_id', category_id).limit(1),
    ]);
    const readError = category.error ?? teams.error ?? firstMatch.error;
    if (readError) throw readError;

    let plan;
    try {
      plan = planImport({
        pairs: registrations.duplas,
        teams: (teams.data as unknown as TeamRow[]).map(({ team_contacts, ...team }) => ({
          ...team,
          inscricao_id: team_contacts?.inscricao_id ?? null,
        })),
        numTeams: category.data!.num_teams,
        hasBracket: firstMatch.data!.length > 0,
      });
    } catch (error) {
      return json({ error: (error as Error).message }, 409);
    }

    const newTeams = plan.newTeams.map((team) => ({ id: crypto.randomUUID(), ...team }));
    if (newTeams.length > 0) {
      const { error } = await supabase
        .from('teams')
        .insert(newTeams.map(({ contact: _contact, ...team }) => ({ ...team, category_id })));
      if (error) throw error;
    }

    const contacts = [...plan.contacts, ...newTeams.map(({ id, contact }) => ({ team_id: id, ...contact }))];
    if (contacts.length > 0) {
      const { error } = await supabase.from('team_contacts').upsert(contacts);
      if (error) throw error;
    }

    for (const { id, name } of plan.renames) {
      const { error } = await supabase.from('teams').update({ name }).eq('id', id);
      if (error) throw error;
    }

    return json({
      added: newTeams.length,
      updated: plan.contacts.length,
      withoutPhone: contacts.filter((contact) => !contact.phone && !contact.partner_phone).length,
      missing: plan.missing,
      skipped: plan.skipped,
    });
  } catch (error) {
    console.error('importar-inscricoes:', error);
    return json({ error: 'Não foi possível importar as inscrições. Tente de novo.' }, 500);
  }
});
