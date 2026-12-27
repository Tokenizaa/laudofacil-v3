import { BookOpen, FileText, Plus, Scale, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TemplatesLibraryView } from '../../components/TemplatesLibraryView';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { hasPermission } from '../../lib/rbac';
import type { MemberRole, ReportTemplate } from '../../types/domain';
import {
  createKnowledgeSourceClient,
  fetchKnowledgeDocuments,
  fetchKnowledgeSources,
  fetchLegalDocuments,
  fetchLegalSources,
  searchCrossLegalTechnical,
  searchTechnicalKnowledge,
  type KnowledgeDocumentSummary,
  type KnowledgeSearchHit,
  type KnowledgeSourceSummary,
} from './knowledgeClient';

type LibraryTab = 'modelos' | 'tecnica' | 'juridica';

interface ConhecimentoLibraryPageProps {
  orgId: string;
  role: MemberRole;
  templates: ReportTemplate[];
  onRefresh: () => Promise<void>;
}

const TABS: Array<{ key: LibraryTab; label: string; icon: typeof BookOpen }> = [
  { key: 'modelos', label: 'Modelos de laudo', icon: FileText },
  { key: 'tecnica', label: 'Acervo técnico (RAG)', icon: BookOpen },
  { key: 'juridica', label: 'Base jurídica e cruzada', icon: Scale },
];

export function ConhecimentoLibraryPage({
  orgId,
  role,
  templates,
  onRefresh,
}: ConhecimentoLibraryPageProps) {
  const [activeTab, setActiveTab] = useState<LibraryTab>('modelos');
  const canManageSources = hasPermission(role, 'org.manage') || hasPermission(role, 'templates.manage');

  // Technical knowledge state
  const [techSources, setTechSources] = useState<KnowledgeSourceSummary[]>([]);
  const [techDocs, setTechDocs] = useState<KnowledgeDocumentSummary[]>([]);
  const [techError, setTechError] = useState<string | null>(null);
  const [techLoading, setTechLoading] = useState(false);
  const [techQuery, setTechQuery] = useState('');
  const [techHits, setTechHits] = useState<KnowledgeSearchHit[] | null>(null);
  const [newSource, setNewSource] = useState({
    nome: '',
    instituicao: '',
    url: '',
    categoria: 'norma_tecnica',
  });
  const [creatingSource, setCreatingSource] = useState(false);
  const [sourceFeedback, setSourceFeedback] = useState<string | null>(null);

  // Legal knowledge state
  const [legalSources, setLegalSources] = useState<KnowledgeSourceSummary[]>([]);
  const [legalDocs, setLegalDocs] = useState<KnowledgeDocumentSummary[]>([]);
  const [legalError, setLegalError] = useState<string | null>(null);
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalQuery, setLegalQuery] = useState('');
  const [legalHits, setLegalHits] = useState<KnowledgeSearchHit[] | null>(null);
  const [crossTechHits, setCrossTechHits] = useState<KnowledgeSearchHit[] | null>(null);

  const loadTechnical = useCallback(async () => {
    setTechLoading(true);
    setTechError(null);
    const [srcRes, docRes] = await Promise.all([
      fetchKnowledgeSources(orgId),
      fetchKnowledgeDocuments(orgId),
    ]);
    if (!srcRes.ok) {
      setTechError(srcRes.error || 'Base técnica indisponível neste ambiente.');
      setTechSources([]);
      setTechDocs([]);
    } else {
      setTechSources(srcRes.data?.sources ?? []);
      setTechDocs(docRes.data?.documents ?? []);
    }
    setTechLoading(false);
  }, [orgId]);

  const loadLegal = useCallback(async () => {
    setLegalLoading(true);
    setLegalError(null);
    const [srcRes, docRes] = await Promise.all([
      fetchLegalSources(orgId),
      fetchLegalDocuments(orgId),
    ]);
    if (!srcRes.ok) {
      setLegalError(srcRes.error || 'Base jurídica indisponível neste ambiente.');
      setLegalSources([]);
      setLegalDocs([]);
    } else {
      setLegalSources(srcRes.data?.sources ?? []);
      setLegalDocs(docRes.data?.documents ?? []);
    }
    setLegalLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (activeTab === 'tecnica') void loadTechnical();
    if (activeTab === 'juridica') void loadLegal();
  }, [activeTab, loadTechnical, loadLegal]);

  const handleTechSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!techQuery.trim()) return;
    setTechLoading(true);
    setTechError(null);
    const res = await searchTechnicalKnowledge(orgId, techQuery.trim(), 8);
    if (!res.ok) {
      setTechError(res.error || 'Falha na busca semântica.');
      setTechHits(null);
    } else {
      setTechHits(res.data?.results ?? res.data?.chunks ?? []);
    }
    setTechLoading(false);
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingSource(true);
    setSourceFeedback(null);
    setTechError(null);
    const res = await createKnowledgeSourceClient(orgId, newSource);
    if (!res.ok) {
      setTechError(res.error || 'Não foi possível cadastrar a fonte.');
    } else {
      setSourceFeedback('Fonte institucional cadastrada com sucesso.');
      setNewSource({ nome: '', instituicao: '', url: '', categoria: 'norma_tecnica' });
      await loadTechnical();
    }
    setCreatingSource(false);
  };

  const handleCrossSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!legalQuery.trim()) return;
    setLegalLoading(true);
    setLegalError(null);
    const res = await searchCrossLegalTechnical(orgId, legalQuery.trim(), 8);
    if (!res.ok) {
      setLegalError(res.error || 'Falha na busca cruzada técnico-jurídica.');
      setLegalHits(null);
      setCrossTechHits(null);
    } else {
      setLegalHits(res.data?.legal ?? res.data?.results ?? []);
      setCrossTechHits(res.data?.technical ?? []);
    }
    setLegalLoading(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Biblioteca de Conhecimento"
        description="Modelos oficiais de laudo, acervo técnico indexado e busca cruzada com legislação e jurisprudência."
      />

      <div
        role="tablist"
        aria-label="Seções da biblioteca de conhecimento"
        className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'modelos' && (
        <TemplatesLibraryView
          orgId={orgId}
          role={role}
          templates={templates}
          onRefresh={onRefresh}
        />
      )}

      {activeTab === 'tecnica' && (
        <div className="space-y-6">
          {techError && (
            <AlertBanner tone="warning" onClose={() => setTechError(null)}>
              {techError}
            </AlertBanner>
          )}
          {sourceFeedback && (
            <AlertBanner tone="success" onClose={() => setSourceFeedback(null)}>
              {sourceFeedback}
            </AlertBanner>
          )}

          <Card className="p-5 space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Busca semântica no acervo técnico (RAG)
            </h2>
            <form onSubmit={handleTechSearch} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  value={techQuery}
                  onChange={(e) => setTechQuery(e.target.value)}
                  placeholder="Ex.: grau de fundamentação NBR 14653-2, regressão linear, saneamento..."
                  className="pl-9"
                  aria-label="Consulta técnica"
                />
              </div>
              <Button type="submit" variant="primary" disabled={techLoading}>
                {techLoading ? 'Buscando...' : 'Buscar referências'}
              </Button>
            </form>

            {techHits && (
              <div className="space-y-2.5 pt-2">
                {techHits.length === 0 ? (
                  <p className="text-[14px] text-[var(--text-muted)]">
                    Nenhum trecho indexado corresponde à consulta.
                  </p>
                ) : (
                  techHits.map((hit, idx) => (
                    <div
                      key={hit.chunkId ?? idx}
                      className="rounded-lg border border-[var(--border-subtle)] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                          {hit.titulo || 'Documento técnico'}
                        </p>
                        {typeof hit.score === 'number' && (
                          <StatusBadge tone="info" showIcon={false}>
                            {(hit.score * 100).toFixed(0)}% relevância
                          </StatusBadge>
                        )}
                      </div>
                      <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                        {hit.snippet || hit.content || 'Trecho sem prévia disponível.'}
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        {hit.instituicao || 'Fonte institucional'}
                        {hit.pagina ? ` · p. ${hit.pagina}` : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Fontes cadastradas ({techSources.length})
              </h3>
              {techSources.length === 0 ? (
                <EmptyState
                  title="Nenhuma fonte técnica listada"
                  description="As fontes institucionais indexadas no Supabase aparecerão aqui."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {techSources.map((src) => (
                    <div key={src.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                          {src.nome}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)] truncate">
                          {src.instituicao} · {src.categoria}
                        </p>
                      </div>
                      <StatusBadge tone="neutral" showIcon={false}>
                        {src.situacao || 'ativa'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Documentos indexados ({techDocs.length})
              </h3>
              {techDocs.length === 0 ? (
                <EmptyState
                  title="Nenhum documento indexado"
                  description="Execute a coleta de uma fonte para popular os trechos pesquisáveis."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {techDocs.map((doc) => (
                    <div key={doc.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                          {doc.titulo}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)] truncate">
                          {doc.instituicao || '—'} · {doc.tipo_documental || 'documento'}
                        </p>
                      </div>
                      <StatusBadge
                        tone={doc.status_processamento === 'indexado' ? 'success' : 'warning'}
                        showIcon={false}
                      >
                        {doc.status_processamento || 'pendente'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {canManageSources && (
            <Card className="p-5 space-y-4">
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Cadastrar fonte institucional (HTTPS público)
              </h3>
              <form onSubmit={handleCreateSource} className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <Field label="Nome" htmlFor="kb-src-name" required>
                    <Input
                      id="kb-src-name"
                      value={newSource.nome}
                      onChange={(e) => setNewSource((s) => ({ ...s, nome: e.target.value }))}
                      placeholder="Ex.: IBAPE Manuais"
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Instituição" htmlFor="kb-src-inst" required>
                    <Input
                      id="kb-src-inst"
                      value={newSource.instituicao}
                      onChange={(e) => setNewSource((s) => ({ ...s, instituicao: e.target.value }))}
                      placeholder="Ex.: IBAPE Nacional"
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="URL HTTPS" htmlFor="kb-src-url" required>
                    <Input
                      id="kb-src-url"
                      type="url"
                      value={newSource.url}
                      onChange={(e) => setNewSource((s) => ({ ...s, url: e.target.value }))}
                      placeholder="https://..."
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Categoria" htmlFor="kb-src-cat">
                    <Select
                      id="kb-src-cat"
                      value={newSource.categoria}
                      onChange={(e) => setNewSource((s) => ({ ...s, categoria: e.target.value }))}
                    >
                      <option value="norma_tecnica">Norma técnica</option>
                      <option value="manual">Manual</option>
                      <option value="estudo">Estudo</option>
                      <option value="outra">Outra</option>
                    </Select>
                  </Field>
                </div>
                <div className="sm:col-span-1">
                  <Button type="submit" variant="primary" disabled={creatingSource} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'juridica' && (
        <div className="space-y-6">
          {legalError && (
            <AlertBanner tone="warning" onClose={() => setLegalError(null)}>
              {legalError}
            </AlertBanner>
          )}

          <Card className="p-5 space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Busca cruzada técnico-jurídica (Cross-RAG)
            </h2>
            <form onSubmit={handleCrossSearch} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  value={legalQuery}
                  onChange={(e) => setLegalQuery(e.target.value)}
                  placeholder="Ex.: perícia judicial desapropriação CPC art. 473 laudo técnico..."
                  className="pl-9"
                  aria-label="Consulta cruzada jurídico-técnica"
                />
              </div>
              <Button type="submit" variant="primary" disabled={legalLoading}>
                {legalLoading ? 'Consultando...' : 'Consultar bases'}
              </Button>
            </form>

            {(legalHits || crossTechHits) && (
              <div className="grid md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-2">
                  <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Referências jurídicas ({legalHits?.length ?? 0})
                  </h3>
                  {(legalHits ?? []).length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">Nenhum resultado jurídico.</p>
                  ) : (
                    (legalHits ?? []).map((h, i) => (
                      <div key={h.chunkId ?? i} className="rounded-lg border border-[var(--border-subtle)] p-3">
                        <p className="text-[13px] font-semibold text-[var(--text-primary)]">{h.titulo || 'Ato jurídico'}</p>
                        <p className="text-[12px] text-[var(--text-secondary)] mt-1">{h.snippet || h.content}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="space-y-2">
                  <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Referências técnicas ({crossTechHits?.length ?? 0})
                  </h3>
                  {(crossTechHits ?? []).length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">Nenhum resultado técnico relacionado.</p>
                  ) : (
                    (crossTechHits ?? []).map((h, i) => (
                      <div key={h.chunkId ?? i} className="rounded-lg border border-[var(--border-subtle)] p-3">
                        <p className="text-[13px] font-semibold text-[var(--text-primary)]">{h.titulo || 'Referência técnica'}</p>
                        <p className="text-[12px] text-[var(--text-secondary)] mt-1">{h.snippet || h.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </Card>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-2">
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Fontes jurídicas ({legalSources.length})
              </h3>
              {legalSources.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Nenhuma fonte jurídica listada neste ambiente.
                </p>
              ) : (
                legalSources.map((src) => (
                  <div key={src.id} className="py-2 border-b border-[var(--border-subtle)] last:border-b-0">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">{src.nome}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">{src.instituicao}</p>
                  </div>
                ))
              )}
            </Card>
            <Card className="p-5 space-y-2">
              <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Documentos jurídicos ({legalDocs.length})
              </h3>
              {legalDocs.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Nenhum documento jurídico indexado neste ambiente.
                </p>
              ) : (
                legalDocs.map((doc) => (
                  <div key={doc.id} className="py-2 border-b border-[var(--border-subtle)] last:border-b-0">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">{doc.titulo}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">{doc.instituicao || '—'}</p>
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
