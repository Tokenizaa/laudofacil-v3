import { BrainCircuit, BookOpen, ExternalLink, Search } from 'lucide-react';
import { useState } from 'react';
import { AlertBanner, Button, Card, StatusBadge } from '../../components/ui/DesignSystem';
import {
  searchCrossLegalTechnical,
  type KnowledgeSearchHit,
} from '../conhecimento/knowledgeClient';

interface ContextualAssistantCardProps {
  orgId: string;
  contextLabel: string;
  suggestedQuery: string;
  onOpenIntelligence: () => void;
  onOpenLibrary: () => void;
}

/**
 * Ponte contextual entre Operação, Conhecimento (RAG) e Inteligência (multiagente).
 * Separa explicitamente cálculos determinísticos de apoio assistido por IA com supervisão humana.
 */
export function ContextualAssistantCard({
  orgId,
  contextLabel,
  suggestedQuery,
  onOpenIntelligence,
  onOpenLibrary,
}: ContextualAssistantCardProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legalHits, setLegalHits] = useState<KnowledgeSearchHit[] | null>(null);
  const [techHits, setTechHits] = useState<KnowledgeSearchHit[] | null>(null);

  const handleQuickLookup = async () => {
    setLoading(true);
    setError(null);
    const res = await searchCrossLegalTechnical(orgId, suggestedQuery, 4);
    if (!res.ok) {
      setError(
        res.error ||
          'Base RAG indisponível neste ambiente. Configure o Supabase administrativo para consultar referências indexadas.',
      );
      setLegalHits(null);
      setTechHits(null);
    } else {
      setLegalHits(res.data?.legal ?? res.data?.results ?? []);
      setTechHits(res.data?.technical ?? []);
    }
    setLoading(false);
  };

  return (
    <Card className="p-5 space-y-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-[var(--accent-primary-fg)]" aria-hidden="true" />
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Apoio técnico e inteligência — {contextLabel}
            </h3>
            <StatusBadge tone="info" showIcon={false}>
              Supervisão humana obrigatória
            </StatusBadge>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Cálculos e validações permanecem determinísticos; a consulta normativa (RAG) e os
            agentes especializados apoiam a análise sem emitir ou assinar laudos sozinhos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" disabled={loading} onClick={() => void handleQuickLookup()}>
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            {loading ? 'Consultando...' : 'Consultar RAG'}
          </Button>
          <Button variant="secondary" size="sm" onClick={onOpenLibrary}>
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Biblioteca
          </Button>
          <Button variant="primary" size="sm" onClick={onOpenIntelligence}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir Inteligência
          </Button>
        </div>
      </div>

      {error && (
        <AlertBanner tone="warning" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {(techHits || legalHits) && (
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Técnico ({techHits?.length ?? 0})
            </p>
            {(techHits ?? []).length === 0 ? (
              <p className="text-[13px] text-[var(--text-muted)]">Sem trechos técnicos indexados.</p>
            ) : (
              (techHits ?? []).map((h, i) => (
                <div key={h.chunkId ?? i} className="rounded-md bg-[var(--bg-surface-subtle)] p-2.5 text-[12px]">
                  <p className="font-semibold text-[var(--text-primary)]">{h.titulo || 'Referência técnica'}</p>
                  <p className="text-[var(--text-secondary)] mt-0.5 line-clamp-2">{h.snippet || h.content}</p>
                </div>
              ))
            )}
          </div>
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Jurídico ({legalHits?.length ?? 0})
            </p>
            {(legalHits ?? []).length === 0 ? (
              <p className="text-[13px] text-[var(--text-muted)]">Sem trechos jurídicos indexados.</p>
            ) : (
              (legalHits ?? []).map((h, i) => (
                <div key={h.chunkId ?? i} className="rounded-md bg-[var(--bg-surface-subtle)] p-2.5 text-[12px]">
                  <p className="font-semibold text-[var(--text-primary)]">{h.titulo || 'Referência jurídica'}</p>
                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">{h.snippet || h.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
