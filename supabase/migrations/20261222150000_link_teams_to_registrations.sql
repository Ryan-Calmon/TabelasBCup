-- Liga a dupla da tabela à inscrição e guarda o WhatsApp dos dois jogadores.
-- Fica em team_contacts, que só admin lê.
BEGIN;

ALTER TABLE public.team_contacts
  ADD COLUMN IF NOT EXISTS partner_phone TEXT,
  ADD COLUMN IF NOT EXISTS inscricao_id UUID;

-- Uma inscrição pode chegar sem telefone
ALTER TABLE public.team_contacts ALTER COLUMN phone DROP NOT NULL;

COMMIT;
