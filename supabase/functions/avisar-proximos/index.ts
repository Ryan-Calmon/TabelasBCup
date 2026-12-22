import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { buildAlerts, getNextMatches } from './alerts.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

interface TeamRow {
  id: string;
  name: string;
  team_contacts: { phone: string | null; partner_phone: string | null } | null;
}

/**
 * Registra quem deve ser avisado de que joga na próxima rodada.
 * MODO DE TESTE: só grava em match_notifications, nenhuma mensagem é enviada.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autorizado' }, 401);

    // Cliente com o login de quem chamou: a RLS garante que só admin lê telefones e grava avisos
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } }, auth: { autoRefreshToken: false, persistSession: false } }
    );
    const { data: role } = await supabase.from('user_roles').select('role').eq('role', 'admin').maybeSingle();
    if (!role) return json({ error: 'Acesso restrito a administradores' }, 403);

    const { category_id } = await req.json();
    if (!category_id) return json({ error: 'Informe a categoria' }, 400);

    const [category, matches, teams] = await Promise.all([
      supabase.from('categories').select('name, alert_courts').eq('id', category_id).single(),
      supabase.from('matches').select('id, match_number, status, team1_id, team2_id').eq('category_id', category_id),
      supabase.from('teams').select('id, name, team_contacts(phone, partner_phone)').eq('category_id', category_id),
    ]);
    const readError = category.error ?? matches.error ?? teams.error;
    if (readError) throw readError;

    const alerts = buildAlerts(
      getNextMatches(matches.data!, category.data!.alert_courts),
      (teams.data as unknown as TeamRow[]).map(({ id, name, team_contacts }) => ({
        id,
        name,
        phones: [team_contacts?.phone, team_contacts?.partner_phone].filter((phone): phone is string => !!phone),
      })),
      category.data!.name,
    );

    if (alerts.length > 0) {
      // O índice único descarta quem já foi avisado deste jogo contra este adversário
      const { error } = await supabase
        .from('match_notifications')
        .upsert(alerts, { onConflict: 'match_id,team_id,opponent_id,phone', ignoreDuplicates: true });
      if (error) throw error;
    }
    return json({ success: true });
  } catch (error) {
    console.error('avisar-proximos:', error);
    return json({ error: 'Não foi possível registrar os avisos' }, 500);
  }
});
