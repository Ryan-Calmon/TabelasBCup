import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Download } from 'lucide-react';
import { toast } from 'sonner';

interface Registrations {
  etapas: { id: string; nome: string; atual: boolean }[];
  categorias: { etapa_id: string; nome: string; duplas: number }[];
}

interface ImportResult {
  added: number;
  updated: number;
  withoutPhone: number;
  missing: string[];
  skipped: string[];
}

interface ImportRegistrationsDialogProps {
  categoryId: string;
  categoryName: string;
  onImported: () => void;
}

const SELECT_CLASS = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function callImport<T>(body: Record<string, string>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('importar-inscricoes', { body });
  if (error) {
    // Em erro HTTP a mensagem útil vem no corpo da resposta
    const details = await (error.context as Response | undefined)?.json?.().catch(() => null);
    throw new Error(details?.error ?? 'Não foi possível falar com o site de inscrições');
  }
  return data as T;
}

const ImportRegistrationsDialog = ({ categoryId, categoryName, onImported }: ImportRegistrationsDialogProps) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [registrations, setRegistrations] = useState<Registrations | null>(null);
  const [error, setError] = useState('');
  const [stageId, setStageId] = useState('');
  const [registeredCategory, setRegisteredCategory] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);

  const stageCategories = registrations?.categorias.filter((category) => category.etapa_id === stageId) ?? [];
  const selected = stageCategories.find((category) => category.nome === registeredCategory);

  const selectStage = (id: string, categories: Registrations['categorias']) => {
    setStageId(id);
    setRegisteredCategory(
      categories.find((category) => category.etapa_id === id && sameName(category.nome, categoryName))?.nome ?? '',
    );
  };

  const run = async (task: () => Promise<void>) => {
    setLoading(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setResult(null);
    run(async () => {
      const data = await callImport<Registrations>({});
      setRegistrations(data);
      selectStage((data.etapas.find((stage) => stage.atual) ?? data.etapas[0])?.id ?? '', data.categorias);
    });
  };

  const handleImport = () =>
    run(async () => {
      const data = await callImport<ImportResult>({
        category_id: categoryId,
        etapa_id: stageId,
        categoria: registeredCategory,
      });
      setResult(data);
      toast.success(`${data.added} dupla(s) importada(s), ${data.updated} atualizada(s)`);
      onImported();
    });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="gap-2 w-full sm:w-auto">
          <Download className="w-4 h-4" />
          Importar inscrições
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Importar inscrições</DialogTitle>
          <DialogDescription>
            Traz as duplas e o WhatsApp dos jogadores do site de inscrições. Pode repetir quando quiser: nada é
            duplicado nem apagado.
          </DialogDescription>
        </DialogHeader>

        {registrations && !result && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="importStage">Etapa</Label>
              <select
                id="importStage"
                value={stageId}
                onChange={(e) => selectStage(e.target.value, registrations.categorias)}
                className={SELECT_CLASS}
                disabled={loading}
              >
                {registrations.etapas.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.nome}{stage.atual ? ' (atual)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="importCategory">Categoria nas inscrições</Label>
              <select
                id="importCategory"
                value={registeredCategory}
                onChange={(e) => setRegisteredCategory(e.target.value)}
                className={SELECT_CLASS}
                disabled={loading}
              >
                <option value="">Escolha a categoria</option>
                {stageCategories.map((category) => (
                  <option key={category.nome} value={category.nome}>
                    {category.nome} ({category.duplas} duplas)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-2 text-sm" role="status">
            <p>{result.added} dupla(s) nova(s) e {result.updated} atualizada(s).</p>
            {result.withoutPhone > 0 && <p>{result.withoutPhone} dupla(s) sem nenhum WhatsApp cadastrado.</p>}
            {result.missing.length > 0 && (
              <p>Não estão mais nas inscrições, confira se devem sair: {result.missing.join(', ')}.</p>
            )}
            {result.skipped.length > 0 && (
              <p>Ficaram de fora porque a chave já foi gerada: {result.skipped.join(', ')}.</p>
            )}
          </div>
        )}

        {loading && !registrations && <p className="text-sm text-muted-foreground">Buscando inscrições...</p>}
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

        <DialogFooter>
          {result ? (
            <Button type="button" onClick={() => setOpen(false)}>Fechar</Button>
          ) : (
            <Button type="button" onClick={handleImport} disabled={loading || !selected}>
              {loading && registrations ? 'Importando...' : selected ? `Importar ${selected.duplas} duplas` : 'Importar'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportRegistrationsDialog;
