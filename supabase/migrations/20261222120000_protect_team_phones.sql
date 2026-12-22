-- Telefones das duplas saem de `teams` (leitura pública) para uma tabela que só admin acessa.
-- A coluna teams.phone continua existindo para não quebrar os sites que ainda gravam nela:
-- o gatilho move o número para team_contacts e deixa a coluna sempre vazia.
BEGIN;

CREATE TABLE IF NOT EXISTS public.team_contacts (
  -- Adiável porque o gatilho grava o contato antes de a dupla nova existir
  team_id UUID PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  phone TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.team_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_contacts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_contacts TO authenticated;
GRANT ALL ON public.team_contacts TO service_role;

DROP POLICY IF EXISTS "Admins can manage team contacts" ON public.team_contacts;
CREATE POLICY "Admins can manage team contacts" ON public.team_contacts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.move_team_phone_to_contacts()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.phone IS NOT NULL THEN
    INSERT INTO public.team_contacts (team_id, phone)
    VALUES (NEW.id, NEW.phone)
    ON CONFLICT (team_id) DO UPDATE SET phone = EXCLUDED.phone, updated_at = now();
    NEW.phone := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS move_team_phone_to_contacts ON public.teams;
CREATE TRIGGER move_team_phone_to_contacts
  BEFORE INSERT OR UPDATE OF phone ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.move_team_phone_to_contacts();

-- Move os telefones já cadastrados
UPDATE public.teams SET phone = phone WHERE phone IS NOT NULL;

COMMIT;
