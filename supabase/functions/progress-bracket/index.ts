import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { getAdvancements } from './advancements.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get authorization header (Supabase automatically validates JWT when verify_jwt is enabled)
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.log('Missing authorization header');
      return new Response(
        JSON.stringify({ error: 'Unauthorized - No auth token provided' }),
        { status: 401, headers: corsHeaders }
      );
    }

    // Create authenticated Supabase client (will use RLS policies)
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { 
        global: { 
          headers: { Authorization: authHeader } 
        }
      }
    );

    // Verify admin role using RLS-protected query
    // This will automatically fail if user is not authenticated or not admin
    const { data: roleData, error: roleError } = await supabaseClient
      .from('user_roles')
      .select('role')
      .eq('role', 'admin')
      .single();

    if (roleError || !roleData) {
      console.log('Admin role verification failed:', roleError?.message || 'No admin role found');
      return new Response(
        JSON.stringify({ error: 'Admin access required' }),
        { status: 403, headers: corsHeaders }
      );
    }

    const { matchId, categoryId } = await req.json();

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!matchId || !categoryId || !uuidRegex.test(matchId) || !uuidRegex.test(categoryId)) {
      console.log('Invalid UUID format for matchId or categoryId');
      return new Response(
        JSON.stringify({ error: 'Invalid ID format' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Initialize admin client for database operations after authorization
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Fetch the completed match
    const { data: completedMatch, error: matchError } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .single();

    if (matchError || !completedMatch) {
      console.error('Error fetching match:', matchError);
      return new Response(
        JSON.stringify({ error: 'Match not found' }),
        { status: 404, headers: corsHeaders }
      );
    }

    // Validate match belongs to specified category
    if (completedMatch.category_id !== categoryId) {
      console.log('Match does not belong to specified category');
      return new Response(
        JSON.stringify({ error: 'Match does not belong to specified category' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Validate match is completed
    if (completedMatch.status !== 'completed') {
      console.log('Match is not in completed status:', completedMatch.status);
      return new Response(
        JSON.stringify({ error: 'Match is not completed' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Fetch all matches for this category
    const { data: allMatches, error: allMatchesError } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('category_id', categoryId);

    if (allMatchesError) {
      console.error('Error fetching all matches:', allMatchesError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch matches' }),
        { status: 500, headers: corsHeaders }
      );
    }

    const advancements = getAdvancements(completedMatch, allMatches ?? []);
    console.log(`Advancing teams from match ${completedMatch.match_number} to ${advancements.length} matches`);

    for (const { matchId: targetId, update } of advancements) {
      const { error: updateError } = await supabaseAdmin
        .from('matches')
        .update(update)
        .eq('id', targetId);

      if (updateError) {
        console.error(`Error updating match ${targetId}:`, updateError);
        return new Response(
          JSON.stringify({ error: 'Failed to advance teams' }),
          { status: 500, headers: corsHeaders }
        );
      }
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Unexpected error in progress-bracket:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: corsHeaders }
    );
  }
});
