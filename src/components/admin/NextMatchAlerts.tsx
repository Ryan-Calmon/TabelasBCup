import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

type Match = Database['public']['Tables']['matches']['Row'];

interface NextMatchAlertsProps {
  categoryId: string;
  courts: number | null;
  /** Jogos já carregados: quando mudam (quadra, resultado), os avisos são recalculados */
  matches: Match[];
  onCourtsChanged: () => void;
}

interface AlertGroup {
  key: string;
  message: string;
  sentAt: string;
  phones: string[];
}

const COURT_OPTIONS = [1, 2, 3, 4];

const NextMatchAlerts = ({ categoryId, courts, matches, onCourtsChanged }: NextMatchAlertsProps) => {
  const [alerts, setAlerts] = useState<AlertGroup[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const refresh = async () => {
      if (courts) {
        const { error } = await supabase.functions.invoke('avisar-proximos', { body: { category_id: categoryId } });
        if (error && !cancelled) toast.error('Não foi possível calcular os avisos dos próximos jogos');
      }

      const { data, error } = await supabase
        .from('match_notifications')
        .select('match_id, team_id, opponent_id, phone, message, sent_at')
        .in('match_id', matches.map((match) => match.id))
        .not('opponent_id', 'is', null)
        .order('sent_at', { ascending: false });
      if (cancelled) return;
      if (error) {
        toast.error('Não foi possível carregar os avisos');
        return;
      }

      // Uma linha por dupla, mesmo com dois telefones
      const groups = new Map<string, AlertGroup>();
      for (const row of data) {
        const key = `${row.match_id}|${row.team_id}|${row.opponent_id}`;
        const group = groups.get(key) ?? { key, message: row.message ?? '', sentAt: row.sent_at, phones: [] };
        if (row.phone) group.phones.push(row.phone);
        groups.set(key, group);
      }
      setAlerts([...groups.values()]);
    };

    refresh();
    return () => {
      cancelled = true;
    };
  }, [categoryId, courts, matches]);

  const handleCourtsChange = async (value: string) => {
    setSaving(true);
    const { error } = await supabase
      .from('categories')
      .update({ alert_courts: value ? Number(value) : null })
      .eq('id', categoryId);
    setSaving(false);
    if (error) {
      toast.error('Não foi possível salvar a configuração dos avisos');
      return;
    }
    onCourtsChanged();
  };

  return (
    <Card>
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="text-lg sm:text-xl">Avisos do próximo jogo (modo de teste)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <p className="text-sm text-muted-foreground">
          Mostra quem seria avisado pelo WhatsApp. Nenhuma mensagem é enviada.
        </p>
        <div className="space-y-2">
          <Label htmlFor="alertCourts">Quadras desta categoria</Label>
          <select
            id="alertCourts"
            value={courts ?? ''}
            onChange={(e) => handleCourtsChange(e.target.value)}
            disabled={saving}
            className="flex h-10 w-full sm:w-64 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <option value="">Avisos desligados</option>
            {COURT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === 1 ? '1 quadra' : `${option} quadras`}
              </option>
            ))}
          </select>
        </div>

        {alerts.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border max-h-96 overflow-y-auto">
            {alerts.map((alert) => (
              <li key={alert.key} className="py-3 text-sm space-y-1">
                <p>{alert.message}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(alert.sentAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  {' · '}
                  {alert.phones.length > 0
                    ? alert.phones.join(', ')
                    : <span className="text-destructive">Sem WhatsApp, avise pessoalmente</span>}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          courts && (
            <p className="text-sm text-muted-foreground">
              Os avisos aparecem quando o primeiro jogo da categoria entrar em quadra.
            </p>
          )
        )}
      </CardContent>
    </Card>
  );
};

export default NextMatchAlerts;
