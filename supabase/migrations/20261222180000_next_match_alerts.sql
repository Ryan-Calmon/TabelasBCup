-- Aviso automático de "seu jogo é o da próxima rodada".
BEGIN;

-- Quadras usadas pela categoria: define quantos jogos à frente são avisados. NULL = aviso desligado.
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS alert_courts SMALLINT CHECK (alert_courts BETWEEN 1 AND 4);

ALTER TABLE public.match_notifications
  ADD COLUMN IF NOT EXISTS opponent_id UUID REFERENCES public.teams(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS message TEXT;

-- Um aviso por jogo, adversário e telefone. Se um resultado corrigido trocar o adversário, avisa de novo.
-- Os envios manuais não têm opponent_id e continuam podendo se repetir.
CREATE UNIQUE INDEX IF NOT EXISTS match_notifications_one_alert
  ON public.match_notifications (match_id, team_id, opponent_id, phone);

COMMIT;
