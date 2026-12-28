import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FolderOpen,
  Plus,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  ModalShell,
  PageHeader,
  ProgressBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/DesignSystem';
import {
  createPropertyDocument,
  saveJob,
  saveProperty,
  updatePropertyDocumentMeta,
} from '../../lib/dataService';
import {
  buildDomainPath,
  type ProjectTab,
} from '../../lib/domainRoutes';
import { uploadOriginalFile } from '../../lib/fileStorage';
import { toUserFriendlyError } from '../../lib/userMessages';
import {
  BRAZILIAN_STATES,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CONFERENCE_LABELS,
  MODALITY_LABELS,
  STATUS_LABELS,
  type BusinessProject,
  type Client,
  type DocumentConferenceStatus,
  type JobModality,
  type Professional,
  type Property,
  type PropertyDocument,
  type PropertyDocumentCategory,
  type PropertyEvidence,
  type TechnicalJob,
} from '../../types/domain';
import {
  buildProjectScopeSummary,
  computePropertyDossierProgress,
  getClientsForProject,
  JOB_STATUS_TONES,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  type ProjectClientLink,
} from './operacaoModel';
import {
  saveBusinessProject,
  updateBusinessProjectStatus,
} from './projectService';

interface ProjetoWorkspacePageProps {
  orgId: string;
  projectId: string;
  activeTab: ProjectTab;
  projects: BusinessProject[];
  projectLinks: ProjectClientLink[];
  clients: Client[];
  properties: Property[];
  jobs: TechnicalJob[];
  professionals: Professional[];
  documents: PropertyDocument[];
  evidence: PropertyEvidence[];
  canWriteProject: boolean;
  canWriteProperty: boolean;
  canCreateJob: boolean;
  canWriteDocument: boolean;
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
}

const TABS: Array<{ key: ProjectTab; label: string }> = [
  { key: 'visao_geral', label: 'Projeto' },
];

export function ProjetoWorkspacePage({
  orgId,
  projectId,
  activeTab,
  projects,
  projectLinks,
  clients,
  properties,
  jobs,
  professionals,
  documents,
  evidence,
  canWriteProject,
  canWriteProperty,
  canCreateJob,
  canWriteDocument,
  onNavigate,
  onRefresh,
}: ProjetoWorkspacePageProps) {
  const project = projects.find((p) => p.id === projectId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Edit project metadata
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({
    name: '',
    code: '',
    description: '',
    startDate: '',
    targetDate: '',
  });
  // New property modal
  const [showNewProp, setShowNewProp] = useState(false);
  const [propForm, setPropForm] = useState({
    title: '',
    category: 'urbano' as 'urbano' | 'rural',
    propertyType: 'Apartamento',
    city: '',
    state: 'SP',
    address: '',
    matricula: '',
    clientId: '',
  });

  // New job modal
  const [showNewJob, setShowNewJob] = useState(false);
  const [jobForm, setJobForm] = useState({
    title: '',
    modality: 'avaliacao_urbana' as JobModality,
    propertyId: '',
    responsibleProfId: '',
    dueDate: '',
    purpose: '',
  });

  // New document modal
  const [showNewDoc, setShowNewDoc] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docForm, setDocForm] = useState({
    name: '',
    category: 'matricula_registro' as PropertyDocumentCategory,
    propertyId: '',
    sourceOrigin: '',
    notes: '',
  });

  useEffect(() => {
    if (project) {
      setMetaForm({
        name: project.name,
        code: project.code ?? '',
        description: project.description ?? '',
        startDate: project.startDate ?? '',
        targetDate: project.targetDate ?? '',
      });
    }
  }, [project?.id, project?.updatedAt]);

  if (!project) {
    return (
      <EmptyState
        title="Projeto não encontrado"
        description="O projeto solicitado não existe ou não pertence à organização ativa."
        action={
          <Button
            variant="secondary"
            onClick={() =>
              onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_overview' }))
            }
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar à visão geral
          </Button>
        }
      />
    );
  }

  const scoped = buildProjectScopeSummary({
    projectId: project.id,
    properties,
    jobs,
    documents,
    evidence,
  });
  const linkedClients = getClientsForProject(project.id, clients, projectLinks);
  const primaryClientId = linkedClients[0]?.id ?? '';

  const goTab = (tab: ProjectTab) => {
    onNavigate(
      buildDomainPath({
        domain: 'operacao',
        kind: 'operacao_project_detail',
        projectId: project.id,
        tab,
      }),
    );
  };

  const handleStatusChange = async (status: BusinessProject['status']) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await updateBusinessProjectStatus(orgId, project.id, status);
      await onRefresh();
      setFeedback(`Situação do projeto atualizada para "${PROJECT_STATUS_LABELS[status]}".`);
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível alterar a situação do projeto.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveBusinessProject(
        orgId,
        {
          name: metaForm.name,
          code: metaForm.code,
          description: metaForm.description,
          status: project.status,
          startDate: metaForm.startDate,
          targetDate: metaForm.targetDate,
        },
        project.id,
      );
      await onRefresh();
      setEditingMeta(false);
      setFeedback('Dados do projeto atualizados.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao atualizar dados do projeto.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propForm.title.trim() || !propForm.city.trim()) {
      setError('Informe título e cidade do imóvel.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await saveProperty(orgId, {
        projectId: project.id,
        clientId: propForm.clientId || primaryClientId || undefined,
        title: propForm.title.trim(),
        category: propForm.category,
        propertyType: propForm.propertyType.trim() || 'Imóvel',
        city: propForm.city.trim(),
        state: propForm.state,
        address: propForm.address.trim() || undefined,
        matricula: propForm.matricula.trim() || undefined,
      });
      await onRefresh();
      setShowNewProp(false);
      setPropForm({
        title: '',
        category: 'urbano',
        propertyType: 'Apartamento',
        city: '',
        state: 'SP',
        address: '',
        matricula: '',
        clientId: '',
      });
      setFeedback('Imóvel incluído no projeto.');
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_property_detail',
          propertyId: id,
          tab: 'visao_geral',
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao cadastrar imóvel no projeto.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.title.trim()) {
      setError('Informe o título do trabalho técnico.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await saveJob(orgId, {
        projectId: project.id,
        clientId: primaryClientId || undefined,
        propertyId: jobForm.propertyId || scoped.properties[0]?.id || undefined,
        responsibleProfId: jobForm.responsibleProfId || undefined,
        title: jobForm.title.trim(),
        modality: jobForm.modality,
        status: 'planejamento',
        dueDate: jobForm.dueDate || undefined,
        purpose: jobForm.purpose.trim() || undefined,
      });
      await onRefresh();
      setShowNewJob(false);
      setJobForm({
        title: '',
        modality: 'avaliacao_urbana',
        propertyId: '',
        responsibleProfId: '',
        dueDate: '',
        purpose: '',
      });
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_job_detail',
          jobId: id,
          tab: 'resumo',
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao criar trabalho técnico.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPropertyId = docForm.propertyId || scoped.properties[0]?.id;
    if (!targetPropertyId) {
      setError('Cadastre ao menos um imóvel neste projeto antes de anexar documentos.');
      return;
    }
    if (!docForm.name.trim()) {
      setError('Informe o nome do documento.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let uploadMeta: {
        storageBackend: 'supabase_storage' | 'indexeddb_local' | 'metadata_only';
        storagePath?: string;
        originalFileName?: string;
        mimeType?: string;
        fileSizeBytes?: number;
        sha256?: string;
      } = { storageBackend: 'metadata_only' };

      if (docFile) {
        const up = await uploadOriginalFile({
          orgId,
          propertyId: targetPropertyId,
          kind: 'documents',
          itemId:
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `doc_${Date.now()}`,
          file: docFile,
        });
        uploadMeta = {
          storageBackend: up.storageBackend,
          storagePath: up.storagePath,
          originalFileName: up.originalFileName,
          mimeType: up.mimeType,
          fileSizeBytes: up.fileSizeBytes,
          sha256: up.sha256,
        };
      }

      await createPropertyDocument(orgId, targetPropertyId, {
        projectId: project.id,
        name: docForm.name.trim(),
        category: docForm.category,
        conferenceStatus: 'pendente',
        sourceOrigin: docForm.sourceOrigin.trim() || undefined,
        notes: docForm.notes.trim() || undefined,
        ...uploadMeta,
      });
      await onRefresh();
      setShowNewDoc(false);
      setDocFile(null);
      setDocForm({
        name: '',
        category: 'matricula_registro',
        propertyId: '',
        sourceOrigin: '',
        notes: '',
      });
      setFeedback('Documento registrado no projeto.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível registrar o documento.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDocStatus = async (
    doc: PropertyDocument,
    next: DocumentConferenceStatus,
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updatePropertyDocumentMeta(orgId, doc.propertyId, doc.id, {
        conferenceStatus: next,
      });
      await onRefresh();
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao atualizar conferência do documento.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        description={
          project.description ||
          `Projeto ${project.code || project.id} · Centro unificado de imóveis, trabalhos técnicos e documentação.`
        }
        meta={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge tone={PROJECT_STATUS_TONES[project.status]}>
              Situação do projeto: {PROJECT_STATUS_LABELS[project.status]}
            </StatusBadge>
            {project.code && (
              <span className="font-mono text-[13px] text-[var(--text-muted)]">
                {project.code}
              </span>
            )}
            {project.targetDate && (
              <span className="text-[13px] text-[var(--text-muted)]">
                Prazo: {project.targetDate}
              </span>
            )}
          </div>
        }
        actions={
          canWriteProject ? (
            <Select
              aria-label="Alterar situação do projeto"
              value={project.status}
              disabled={busy}
              onChange={(e) =>
                void handleStatusChange(e.target.value as BusinessProject['status'])
              }
              className="min-w-[180px]"
            >
              {(Object.keys(PROJECT_STATUS_LABELS) as Array<BusinessProject['status']>).map(
                (st) => (
                  <option key={st} value={st}>
                    {PROJECT_STATUS_LABELS[st]}
                  </option>
                ),
              )}
            </Select>
          ) : undefined
        }
      />

      {error && (
        <AlertBanner tone="error" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {feedback && (
        <AlertBanner tone="success" onClose={() => setFeedback(null)}>
          {feedback}
        </AlertBanner>
      )}

      {/* Unified project navigation tabs */}
      <div
        role="tablist"
        aria-label="Seções do projeto"
        className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px"
      >
        {TABS.map((t) => {
          const active = activeTab === t.key;
          const badge =
            t.key === 'imoveis'
              ? scoped.properties.length
              : t.key === 'trabalhos'
                ? scoped.jobs.length
                : t.key === 'documentos'
                  ? scoped.documents.length
                  : undefined;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => goTab(t.key)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{t.label}</span>
              {typeof badge === 'number' && (
                <span className="text-[12px] tabular-nums opacity-80">({badge})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB: VISÃO GERAL */}
      {activeTab === 'visao_geral' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <p className="text-[13px] text-[var(--text-muted)]">Imóveis</p>
              <p className="bt-kpi-value mt-1">{scoped.properties.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[13px] text-[var(--text-muted)]">Trabalhos em aberto</p>
              <p className="bt-kpi-value mt-1">{scoped.openJobs}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[13px] text-[var(--text-muted)]">Trabalhos concluídos</p>
              <p className="bt-kpi-value mt-1">{scoped.emittedJobs}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[13px] text-[var(--text-muted)]">Documentos pendentes</p>
              <p className="bt-kpi-value mt-1">{scoped.pendingDocs}</p>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                  Informações do projeto
                </h2>
                {canWriteProject && !editingMeta && (
                  <Button size="sm" variant="secondary" onClick={() => setEditingMeta(true)}>
                    Editar
                  </Button>
                )}
              </div>
              {editingMeta ? (
                <form onSubmit={handleSaveMeta} className="space-y-3">
                  <Field label="Nome" htmlFor="pmeta-name" required>
                    <Input
                      id="pmeta-name"
                      value={metaForm.name}
                      onChange={(e) => setMetaForm((f) => ({ ...f, name: e.target.value }))}
                      required
                    />
                  </Field>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <Field label="Código" htmlFor="pmeta-code">
                      <Input
                        id="pmeta-code"
                        value={metaForm.code}
                        onChange={(e) => setMetaForm((f) => ({ ...f, code: e.target.value }))}
                      />
                    </Field>
                    <Field label="Início" htmlFor="pmeta-start">
                      <Input
                        id="pmeta-start"
                        type="date"
                        value={metaForm.startDate}
                        onChange={(e) => setMetaForm((f) => ({ ...f, startDate: e.target.value }))}
                      />
                    </Field>
                    <Field label="Prazo previsto" htmlFor="pmeta-target">
                      <Input
                        id="pmeta-target"
                        type="date"
                        value={metaForm.targetDate}
                        onChange={(e) => setMetaForm((f) => ({ ...f, targetDate: e.target.value }))}
                      />
                    </Field>
                  </div>
                  <Field label="Escopo / descrição" htmlFor="pmeta-desc">
                    <Textarea
                      id="pmeta-desc"
                      value={metaForm.description}
                      onChange={(e) => setMetaForm((f) => ({ ...f, description: e.target.value }))}
                    />
                  </Field>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setEditingMeta(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" variant="primary" disabled={busy}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Salvar
                    </Button>
                  </div>
                </form>
              ) : (
                <dl className="grid sm:grid-cols-2 gap-4 text-[14px]">
                  <div>
                    <dt className="text-[var(--text-muted)]">Código</dt>
                    <dd className="font-mono text-[var(--text-primary)]">{project.code || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Período</dt>
                    <dd className="text-[var(--text-primary)]">
                      {project.startDate || '—'} até {project.targetDate || 'em aberto'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[var(--text-muted)]">Descrição</dt>
                    <dd className="text-[var(--text-secondary)] whitespace-pre-wrap mt-0.5">
                      {project.description || 'Nenhuma descrição informada.'}
                    </dd>
                  </div>
                </dl>
              )}
            </Card>

          </div>

          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                  Imóvel(is) deste projeto ({scoped.properties.length})
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mt-1">
                  Abra um imóvel para acessar seus trabalhos técnicos, documentos e laudos.
                </p>
              </div>
              {canWriteProperty && (
                <Button size="sm" variant="primary" onClick={() => setShowNewProp(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Adicionar imóvel
                </Button>
              )}
            </div>
            {scoped.properties.length === 0 ? (
              <p className="text-[14px] text-[var(--text-muted)] py-3">
                Este projeto ainda não tem imóvel. Adicione o imóvel para iniciar os trabalhos técnicos.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {scoped.properties.map((property) => (
                  <button
                    key={property.id}
                    type="button"
                    onClick={() => onNavigate(buildDomainPath({
                      domain: 'operacao',
                      kind: 'operacao_property_detail',
                      propertyId: property.id,
                      tab: 'visao_geral',
                    }))}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] rounded-lg px-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] text-[var(--text-primary)] truncate">
                        {property.title}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                        {property.propertyType} · {property.city}/{property.state}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--accent-primary-fg)] shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </Card>

        </div>
      )}

      {/* TAB: IMÓVEIS */}
      {activeTab === 'imoveis' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Imóveis do projeto ({scoped.properties.length})
            </h2>
            {canWriteProperty && (
              <Button variant="primary" onClick={() => setShowNewProp(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Cadastrar imóvel
              </Button>
            )}
          </div>

          {scoped.properties.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum imóvel neste projeto"
              description="Cadastre o primeiro imóvel para vincular documentos, pesquisas de mercado e trabalhos técnicos."
              action={
                canWriteProperty ? (
                  <Button variant="primary" onClick={() => setShowNewProp(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Cadastrar imóvel
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {scoped.properties.map((prop) => {
                const propJobs = scoped.jobs.filter((j) => j.propertyId === prop.id);
                const propDocs = scoped.documents.filter((d) => d.propertyId === prop.id);
                const propEvs = scoped.evidence.filter((e) => e.propertyId === prop.id);
                const progress = computePropertyDossierProgress({
                  property: prop,
                  jobs: propJobs,
                  documents: propDocs,
                  evidence: propEvs,
                });
                return (
                  <Card key={prop.id} className="p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[16px] font-semibold text-[var(--text-primary)] truncate">
                          {prop.title}
                        </p>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {prop.category === 'urbano' ? 'Urbano' : 'Rural'} · {prop.propertyType} ·{' '}
                          {prop.city}/{prop.state}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          onNavigate(
                            buildDomainPath({
                              domain: 'operacao',
                              kind: 'operacao_property_detail',
                              propertyId: prop.id,
                              tab: 'visao_geral',
                            }),
                          )
                        }
                      >
                        Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                    <ProgressBar value={progress.percent} label="Completude do dossiê" />
                    <p className="text-[13px] text-[var(--text-muted)]">
                      {propJobs.length} trabalho(s) · {propDocs.length} doc(s) · {propEvs.length}{' '}
                      evidência(s)
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: TRABALHOS TÉCNICOS */}
      {activeTab === 'trabalhos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Trabalhos técnicos ({scoped.jobs.length})
            </h2>
            {canCreateJob && (
              <Button variant="primary" onClick={() => setShowNewJob(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Novo trabalho técnico
              </Button>
            )}
          </div>

          {scoped.jobs.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum trabalho técnico neste projeto"
              description="Abra avaliações, vistorias ou perícias diretamente dentro deste projeto."
              action={
                canCreateJob ? (
                  <Button variant="primary" onClick={() => setShowNewJob(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Novo trabalho técnico
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {scoped.jobs.map((job) => {
                const prop = scoped.properties.find((p) => p.id === job.propertyId);
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() =>
                      onNavigate(
                        buildDomainPath({
                          domain: 'operacao',
                          kind: 'operacao_job_detail',
                          jobId: job.id,
                          tab: 'resumo',
                        }),
                      )
                    }
                    className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                          {job.title}
                        </span>
                        <StatusBadge tone={JOB_STATUS_TONES[job.status]}>
                          {STATUS_LABELS[job.status]}
                        </StatusBadge>
                      </div>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        Modalidade: {MODALITY_LABELS[job.modality]}
                        {prop ? ` · Imóvel: ${prop.title}` : ''}
                        {job.dueDate ? ` · Prazo: ${job.dueDate}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-primary-fg)] shrink-0">
                      Executar <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* TAB: DOCUMENTAÇÃO */}
      {activeTab === 'documentos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Documentação do projeto ({scoped.documents.length})
            </h2>
            {canWriteDocument && (
              <Button variant="primary" onClick={() => setShowNewDoc(true)}>
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Registrar documento
              </Button>
            )}
          </div>

          {scoped.documents.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum documento anexado ao projeto"
              description="Centralize matrículas, plantas, certidões e pareceres vinculados aos imóveis deste projeto."
              action={
                canWriteDocument && scoped.properties.length > 0 ? (
                  <Button variant="primary" onClick={() => setShowNewDoc(true)}>
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    Registrar documento
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {scoped.documents.map((doc) => {
                const prop = properties.find((p) => p.id === doc.propertyId);
                return (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                        {doc.name}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]}
                        {prop ? ` · ${prop.title}` : ''}
                        {doc.includedDate ? ` · ${doc.includedDate}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canWriteDocument ? (
                        <Select
                          aria-label={`Status de conferência de ${doc.name}`}
                          value={doc.conferenceStatus}
                          disabled={busy}
                          onChange={(e) =>
                            void handleToggleDocStatus(
                              doc,
                              e.target.value as DocumentConferenceStatus,
                            )
                          }
                          className="text-[13px] min-h-9"
                        >
                          {(
                            Object.keys(
                              DOCUMENT_CONFERENCE_LABELS,
                            ) as DocumentConferenceStatus[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {DOCUMENT_CONFERENCE_LABELS[st]}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <StatusBadge
                          tone={
                            doc.conferenceStatus === 'conferido' ||
                            doc.conferenceStatus === 'emitido'
                              ? 'success'
                              : doc.conferenceStatus === 'inconsistente'
                                ? 'error'
                                : 'warning'
                          }
                        >
                          {DOCUMENT_CONFERENCE_LABELS[doc.conferenceStatus]}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* TAB: DOSSIÊ */}
      {activeTab === 'dossie' && (
        <div className="space-y-5">
          <Card className="p-6 space-y-4">
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
                Consolidação do dossiê do projeto
              </h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Visão integrada da completude documental e técnica de cada imóvel vinculado.
              </p>
            </div>
            {scoped.properties.length === 0 ? (
              <p className="text-[14px] text-[var(--text-muted)]">
                Inclua um imóvel na aba “Imóveis” para acompanhar o checklist do dossiê.
              </p>
            ) : (
              <div className="space-y-5">
                {scoped.properties.map((prop) => {
                  const propJobs = scoped.jobs.filter((j) => j.propertyId === prop.id);
                  const propDocs = scoped.documents.filter((d) => d.propertyId === prop.id);
                  const propEvs = scoped.evidence.filter((e) => e.propertyId === prop.id);
                  const progress = computePropertyDossierProgress({
                    property: prop,
                    jobs: propJobs,
                    documents: propDocs,
                    evidence: propEvs,
                  });
                  return (
                    <div
                      key={prop.id}
                      className="rounded-xl border border-[var(--border-subtle)] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                            {prop.title}
                          </h3>
                          <p className="text-[13px] text-[var(--text-muted)]">
                            {prop.city}/{prop.state} · {propDocs.length} doc(s) · {propEvs.length}{' '}
                            evidência(s)
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            onNavigate(
                              buildDomainPath({
                                domain: 'operacao',
                                kind: 'operacao_property_detail',
                                propertyId: prop.id,
                                tab: 'dossie',
                              }),
                            )
                          }
                        >
                          Ver dossiê do imóvel
                        </Button>
                      </div>
                      <ProgressBar value={progress.percent} label="Prontidão" />
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[13px]">
                        {progress.items.map((item) => (
                          <div
                            key={item.key}
                            className="flex items-start gap-2 rounded-lg bg-[var(--bg-surface-subtle)] px-3 py-2"
                          >
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 mt-0.5 ${
                                item.done
                                  ? 'text-[var(--status-success-fg)]'
                                  : 'text-[var(--text-muted)] opacity-50'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--text-primary)]">{item.label}</p>
                              <p className="text-[12px] text-[var(--text-muted)]">{item.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: New property */}
      {showNewProp && (
        <ModalShell
          title="Cadastrar imóvel no projeto"
          onClose={() => setShowNewProp(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewProp(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-prop-form" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar imóvel'}
              </Button>
            </>
          }
        >
          <form id="proj-new-prop-form" onSubmit={handleCreateProperty} className="space-y-3">
            <Field label="Título / identificação" htmlFor="pp-title" required>
              <Input
                id="pp-title"
                value={propForm.title}
                onChange={(e) => setPropForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ex.: Apto 402 — Ed. Parque Verde"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Categoria" htmlFor="pp-cat">
                <Select
                  id="pp-cat"
                  value={propForm.category}
                  onChange={(e) =>
                    setPropForm((f) => ({
                      ...f,
                      category: e.target.value as 'urbano' | 'rural',
                    }))
                  }
                >
                  <option value="urbano">Urbano</option>
                  <option value="rural">Rural</option>
                </Select>
              </Field>
              <Field label="Tipo do imóvel" htmlFor="pp-type">
                <Input
                  id="pp-type"
                  value={propForm.propertyType}
                  onChange={(e) => setPropForm((f) => ({ ...f, propertyType: e.target.value }))}
                  placeholder="Apartamento, Casa, Galpão..."
                />
              </Field>
            </div>
            <Field label="Endereço" htmlFor="pp-addr">
              <Input
                id="pp-addr"
                value={propForm.address}
                onChange={(e) => setPropForm((f) => ({ ...f, address: e.target.value }))}
              />
            </Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Field label="Cidade" htmlFor="pp-city" required>
                  <Input
                    id="pp-city"
                    value={propForm.city}
                    onChange={(e) => setPropForm((f) => ({ ...f, city: e.target.value }))}
                    required
                  />
                </Field>
              </div>
              <Field label="UF" htmlFor="pp-uf">
                <Select
                  id="pp-uf"
                  value={propForm.state}
                  onChange={(e) => setPropForm((f) => ({ ...f, state: e.target.value }))}
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Matrícula" htmlFor="pp-mat">
              <Input
                id="pp-mat"
                value={propForm.matricula}
                onChange={(e) => setPropForm((f) => ({ ...f, matricula: e.target.value }))}
              />
            </Field>
          </form>
        </ModalShell>
      )}

      {/* Modal: New job */}
      {showNewJob && (
        <ModalShell
          title="Novo trabalho técnico no projeto"
          onClose={() => setShowNewJob(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewJob(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-job-form" disabled={busy}>
                {busy ? 'Criando...' : 'Criar trabalho'}
              </Button>
            </>
          }
        >
          <form id="proj-new-job-form" onSubmit={handleCreateJob} className="space-y-3">
            <Field label="Título do trabalho" htmlFor="pj-title" required>
              <Input
                id="pj-title"
                value={jobForm.title}
                onChange={(e) => setJobForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ex.: Avaliação de garantia — Apto 402"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Modalidade do serviço" htmlFor="pj-mod">
                <Select
                  id="pj-mod"
                  value={jobForm.modality}
                  onChange={(e) =>
                    setJobForm((f) => ({ ...f, modality: e.target.value as JobModality }))
                  }
                >
                  {(Object.keys(MODALITY_LABELS) as JobModality[]).map((mod) => (
                    <option key={mod} value={mod}>
                      {MODALITY_LABELS[mod]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Imóvel vinculado" htmlFor="pj-prop">
                <Select
                  id="pj-prop"
                  value={jobForm.propertyId}
                  onChange={(e) => setJobForm((f) => ({ ...f, propertyId: e.target.value }))}
                >
                  <option value="">Selecionar imóvel...</option>
                  {scoped.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Responsável técnico" htmlFor="pj-prof">
                <Select
                  id="pj-prof"
                  value={jobForm.responsibleProfId}
                  onChange={(e) =>
                    setJobForm((f) => ({ ...f, responsibleProfId: e.target.value }))
                  }
                >
                  <option value="">Definir depois</option>
                  {professionals.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Prazo previsto" htmlFor="pj-due">
                <Input
                  id="pj-due"
                  type="date"
                  value={jobForm.dueDate}
                  onChange={(e) => setJobForm((f) => ({ ...f, dueDate: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Finalidade" htmlFor="pj-purpose">
              <Input
                id="pj-purpose"
                value={jobForm.purpose}
                onChange={(e) => setJobForm((f) => ({ ...f, purpose: e.target.value }))}
                placeholder="Garantia, compra e venda, judicial..."
              />
            </Field>
          </form>
        </ModalShell>
      )}

      {/* Modal: New document */}
      {showNewDoc && (
        <ModalShell
          title="Registrar documento no projeto"
          onClose={() => setShowNewDoc(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewDoc(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-doc-form" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar documento'}
              </Button>
            </>
          }
        >
          <form id="proj-new-doc-form" onSubmit={handleCreateDocument} className="space-y-3">
            <Field label="Nome do documento" htmlFor="pd-name" required>
              <Input
                id="pd-name"
                value={docForm.name}
                onChange={(e) => setDocForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex.: Matrícula atualizada"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Categoria" htmlFor="pd-cat">
                <Select
                  id="pd-cat"
                  value={docForm.category}
                  onChange={(e) =>
                    setDocForm((f) => ({
                      ...f,
                      category: e.target.value as PropertyDocumentCategory,
                    }))
                  }
                >
                  {(Object.keys(DOCUMENT_CATEGORY_LABELS) as PropertyDocumentCategory[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {DOCUMENT_CATEGORY_LABELS[cat]}
                      </option>
                    ),
                  )}
                </Select>
              </Field>
              <Field label="Imóvel" htmlFor="pd-prop" required>
                <Select
                  id="pd-prop"
                  value={docForm.propertyId || scoped.properties[0]?.id || ''}
                  onChange={(e) => setDocForm((f) => ({ ...f, propertyId: e.target.value }))}
                  required
                >
                  {scoped.properties.length === 0 && (
                    <option value="">Cadastre um imóvel primeiro</option>
                  )}
                  {scoped.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Arquivo (opcional)" htmlFor="pd-file">
              <input
                id="pd-file"
                type="file"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="block w-full text-[13px] text-[var(--text-secondary)]"
              />
            </Field>
            <Field label="Origem / fonte" htmlFor="pd-origin">
              <Input
                id="pd-origin"
                value={docForm.sourceOrigin}
                onChange={(e) => setDocForm((f) => ({ ...f, sourceOrigin: e.target.value }))}
                placeholder="Ex.: 2º CRI, Prefeitura, Cliente"
              />
            </Field>
            <Field label="Notas" htmlFor="pd-notes">
              <Textarea
                id="pd-notes"
                value={docForm.notes}
                onChange={(e) => setDocForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </form>
        </ModalShell>
      )}

    </div>
  );
}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                  Imóvel(is) deste projeto ({scoped.properties.length})
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mt-1">
                  Abra um imóvel para acessar seus trabalhos técnicos, documentos e laudos.
                </p>
              </div>
              {canWriteProperty && (
                <Button size="sm" variant="primary" onClick={() => setShowNewProp(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Adicionar imóvel
                </Button>
              )}
            </div>
            {scoped.properties.length === 0 ? (
              <p className="text-[14px] text-[var(--text-muted)] py-3">
                Este projeto ainda não tem imóvel. Adicione o imóvel para iniciar os trabalhos técnicos.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {scoped.properties.map((property) => (
                  <button
                    key={property.id}
                    type="button"
                    onClick={() => onNavigate(buildDomainPath({
                      domain: 'operacao',
                      kind: 'operacao_property_detail',
                      propertyId: property.id,
                      tab: 'visao_geral',
                    }))}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] rounded-lg px-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] text-[var(--text-primary)] truncate">
                        {property.title}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                        {property.propertyType} · {property.city}/{property.state}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--accent-primary-fg)] shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <ContextualAssistantCard
            orgId={orgId}
            contextLabel={project.name}
            suggestedQuery={`${project.name} NBR 14653 avaliação vistoria`}
            onOpenIntelligence={() => onNavigate('/inteligencia/conversas')}
            onOpenLibrary={() => onNavigate('/conhecimento/biblioteca')}
          />
        </div>
      )}

      {/* TAB: IMÓVEIS */}
      {activeTab === 'imoveis' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Imóveis do projeto ({scoped.properties.length})
            </h2>
            {canWriteProperty && (
              <Button variant="primary" onClick={() => setShowNewProp(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Cadastrar imóvel
              </Button>
            )}
          </div>

          {scoped.properties.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum imóvel neste projeto"
              description="Cadastre o primeiro imóvel para vincular documentos, pesquisas de mercado e trabalhos técnicos."
              action={
                canWriteProperty ? (
                  <Button variant="primary" onClick={() => setShowNewProp(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Cadastrar imóvel
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {scoped.properties.map((prop) => {
                const propJobs = scoped.jobs.filter((j) => j.propertyId === prop.id);
                const propDocs = scoped.documents.filter((d) => d.propertyId === prop.id);
                const propEvs = scoped.evidence.filter((e) => e.propertyId === prop.id);
                const progress = computePropertyDossierProgress({
                  property: prop,
                  jobs: propJobs,
                  documents: propDocs,
                  evidence: propEvs,
                });
                return (
                  <Card key={prop.id} className="p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[16px] font-semibold text-[var(--text-primary)] truncate">
                          {prop.title}
                        </p>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {prop.category === 'urbano' ? 'Urbano' : 'Rural'} · {prop.propertyType} ·{' '}
                          {prop.city}/{prop.state}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          onNavigate(
                            buildDomainPath({
                              domain: 'operacao',
                              kind: 'operacao_property_detail',
                              propertyId: prop.id,
                              tab: 'visao_geral',
                            }),
                          )
                        }
                      >
                        Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                    <ProgressBar value={progress.percent} label="Completude do dossiê" />
                    <p className="text-[13px] text-[var(--text-muted)]">
                      {propJobs.length} trabalho(s) · {propDocs.length} doc(s) · {propEvs.length}{' '}
                      evidência(s)
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: TRABALHOS TÉCNICOS */}
      {activeTab === 'trabalhos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Trabalhos técnicos ({scoped.jobs.length})
            </h2>
            {canCreateJob && (
              <Button variant="primary" onClick={() => setShowNewJob(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Novo trabalho técnico
              </Button>
            )}
          </div>

          {scoped.jobs.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum trabalho técnico neste projeto"
              description="Abra avaliações, vistorias ou perícias diretamente dentro deste projeto."
              action={
                canCreateJob ? (
                  <Button variant="primary" onClick={() => setShowNewJob(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Novo trabalho técnico
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {scoped.jobs.map((job) => {
                const prop = scoped.properties.find((p) => p.id === job.propertyId);
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() =>
                      onNavigate(
                        buildDomainPath({
                          domain: 'operacao',
                          kind: 'operacao_job_detail',
                          jobId: job.id,
                          tab: 'resumo',
                        }),
                      )
                    }
                    className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                          {job.title}
                        </span>
                        <StatusBadge tone={JOB_STATUS_TONES[job.status]}>
                          {STATUS_LABELS[job.status]}
                        </StatusBadge>
                      </div>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        Modalidade: {MODALITY_LABELS[job.modality]}
                        {prop ? ` · Imóvel: ${prop.title}` : ''}
                        {job.dueDate ? ` · Prazo: ${job.dueDate}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-primary-fg)] shrink-0">
                      Executar <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* TAB: DOCUMENTAÇÃO */}
      {activeTab === 'documentos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Documentação do projeto ({scoped.documents.length})
            </h2>
            {canWriteDocument && (
              <Button variant="primary" onClick={() => setShowNewDoc(true)}>
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Registrar documento
              </Button>
            )}
          </div>

          {scoped.documents.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />}
              title="Nenhum documento anexado ao projeto"
              description="Centralize matrículas, plantas, certidões e pareceres vinculados aos imóveis deste projeto."
              action={
                canWriteDocument && scoped.properties.length > 0 ? (
                  <Button variant="primary" onClick={() => setShowNewDoc(true)}>
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    Registrar documento
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {scoped.documents.map((doc) => {
                const prop = properties.find((p) => p.id === doc.propertyId);
                return (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                        {doc.name}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]}
                        {prop ? ` · ${prop.title}` : ''}
                        {doc.includedDate ? ` · ${doc.includedDate}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canWriteDocument ? (
                        <Select
                          aria-label={`Status de conferência de ${doc.name}`}
                          value={doc.conferenceStatus}
                          disabled={busy}
                          onChange={(e) =>
                            void handleToggleDocStatus(
                              doc,
                              e.target.value as DocumentConferenceStatus,
                            )
                          }
                          className="text-[13px] min-h-9"
                        >
                          {(
                            Object.keys(
                              DOCUMENT_CONFERENCE_LABELS,
                            ) as DocumentConferenceStatus[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {DOCUMENT_CONFERENCE_LABELS[st]}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <StatusBadge
                          tone={
                            doc.conferenceStatus === 'conferido' ||
                            doc.conferenceStatus === 'emitido'
                              ? 'success'
                              : doc.conferenceStatus === 'inconsistente'
                                ? 'error'
                                : 'warning'
                          }
                        >
                          {DOCUMENT_CONFERENCE_LABELS[doc.conferenceStatus]}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* TAB: DOSSIÊ */}
      {activeTab === 'dossie' && (
        <div className="space-y-5">
          <Card className="p-6 space-y-4">
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
                Consolidação do dossiê do projeto
              </h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Visão integrada da completude documental e técnica de cada imóvel vinculado.
              </p>
            </div>
            {scoped.properties.length === 0 ? (
              <p className="text-[14px] text-[var(--text-muted)]">
                Inclua um imóvel na aba “Imóveis” para acompanhar o checklist do dossiê.
              </p>
            ) : (
              <div className="space-y-5">
                {scoped.properties.map((prop) => {
                  const propJobs = scoped.jobs.filter((j) => j.propertyId === prop.id);
                  const propDocs = scoped.documents.filter((d) => d.propertyId === prop.id);
                  const propEvs = scoped.evidence.filter((e) => e.propertyId === prop.id);
                  const progress = computePropertyDossierProgress({
                    property: prop,
                    jobs: propJobs,
                    documents: propDocs,
                    evidence: propEvs,
                  });
                  return (
                    <div
                      key={prop.id}
                      className="rounded-xl border border-[var(--border-subtle)] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                            {prop.title}
                          </h3>
                          <p className="text-[13px] text-[var(--text-muted)]">
                            {prop.city}/{prop.state} · {propDocs.length} doc(s) · {propEvs.length}{' '}
                            evidência(s)
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            onNavigate(
                              buildDomainPath({
                                domain: 'operacao',
                                kind: 'operacao_property_detail',
                                propertyId: prop.id,
                                tab: 'dossie',
                              }),
                            )
                          }
                        >
                          Ver dossiê do imóvel
                        </Button>
                      </div>
                      <ProgressBar value={progress.percent} label="Prontidão" />
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[13px]">
                        {progress.items.map((item) => (
                          <div
                            key={item.key}
                            className="flex items-start gap-2 rounded-lg bg-[var(--bg-surface-subtle)] px-3 py-2"
                          >
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 mt-0.5 ${
                                item.done
                                  ? 'text-[var(--status-success-fg)]'
                                  : 'text-[var(--text-muted)] opacity-50'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--text-primary)]">{item.label}</p>
                              <p className="text-[12px] text-[var(--text-muted)]">{item.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: New property */}
      {showNewProp && (
        <ModalShell
          title="Cadastrar imóvel no projeto"
          onClose={() => setShowNewProp(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewProp(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-prop-form" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar imóvel'}
              </Button>
            </>
          }
        >
          <form id="proj-new-prop-form" onSubmit={handleCreateProperty} className="space-y-3">
            <Field label="Título / identificação" htmlFor="pp-title" required>
              <Input
                id="pp-title"
                value={propForm.title}
                onChange={(e) => setPropForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ex.: Apto 402 — Ed. Parque Verde"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Categoria" htmlFor="pp-cat">
                <Select
                  id="pp-cat"
                  value={propForm.category}
                  onChange={(e) =>
                    setPropForm((f) => ({
                      ...f,
                      category: e.target.value as 'urbano' | 'rural',
                    }))
                  }
                >
                  <option value="urbano">Urbano</option>
                  <option value="rural">Rural</option>
                </Select>
              </Field>
              <Field label="Tipo do imóvel" htmlFor="pp-type">
                <Input
                  id="pp-type"
                  value={propForm.propertyType}
                  onChange={(e) => setPropForm((f) => ({ ...f, propertyType: e.target.value }))}
                  placeholder="Apartamento, Casa, Galpão..."
                />
              </Field>
            </div>
            <Field label="Endereço" htmlFor="pp-addr">
              <Input
                id="pp-addr"
                value={propForm.address}
                onChange={(e) => setPropForm((f) => ({ ...f, address: e.target.value }))}
              />
            </Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Field label="Cidade" htmlFor="pp-city" required>
                  <Input
                    id="pp-city"
                    value={propForm.city}
                    onChange={(e) => setPropForm((f) => ({ ...f, city: e.target.value }))}
                    required
                  />
                </Field>
              </div>
              <Field label="UF" htmlFor="pp-uf">
                <Select
                  id="pp-uf"
                  value={propForm.state}
                  onChange={(e) => setPropForm((f) => ({ ...f, state: e.target.value }))}
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Matrícula" htmlFor="pp-mat">
              <Input
                id="pp-mat"
                value={propForm.matricula}
                onChange={(e) => setPropForm((f) => ({ ...f, matricula: e.target.value }))}
              />
            </Field>
          </form>
        </ModalShell>
      )}

      {/* Modal: New job */}
      {showNewJob && (
        <ModalShell
          title="Novo trabalho técnico no projeto"
          onClose={() => setShowNewJob(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewJob(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-job-form" disabled={busy}>
                {busy ? 'Criando...' : 'Criar trabalho'}
              </Button>
            </>
          }
        >
          <form id="proj-new-job-form" onSubmit={handleCreateJob} className="space-y-3">
            <Field label="Título do trabalho" htmlFor="pj-title" required>
              <Input
                id="pj-title"
                value={jobForm.title}
                onChange={(e) => setJobForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ex.: Avaliação de garantia — Apto 402"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Modalidade do serviço" htmlFor="pj-mod">
                <Select
                  id="pj-mod"
                  value={jobForm.modality}
                  onChange={(e) =>
                    setJobForm((f) => ({ ...f, modality: e.target.value as JobModality }))
                  }
                >
                  {(Object.keys(MODALITY_LABELS) as JobModality[]).map((mod) => (
                    <option key={mod} value={mod}>
                      {MODALITY_LABELS[mod]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Imóvel vinculado" htmlFor="pj-prop">
                <Select
                  id="pj-prop"
                  value={jobForm.propertyId}
                  onChange={(e) => setJobForm((f) => ({ ...f, propertyId: e.target.value }))}
                >
                  <option value="">Selecionar imóvel...</option>
                  {scoped.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Responsável técnico" htmlFor="pj-prof">
                <Select
                  id="pj-prof"
                  value={jobForm.responsibleProfId}
                  onChange={(e) =>
                    setJobForm((f) => ({ ...f, responsibleProfId: e.target.value }))
                  }
                >
                  <option value="">Definir depois</option>
                  {professionals.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Prazo previsto" htmlFor="pj-due">
                <Input
                  id="pj-due"
                  type="date"
                  value={jobForm.dueDate}
                  onChange={(e) => setJobForm((f) => ({ ...f, dueDate: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Finalidade" htmlFor="pj-purpose">
              <Input
                id="pj-purpose"
                value={jobForm.purpose}
                onChange={(e) => setJobForm((f) => ({ ...f, purpose: e.target.value }))}
                placeholder="Garantia, compra e venda, judicial..."
              />
            </Field>
          </form>
        </ModalShell>
      )}

      {/* Modal: New document */}
      {showNewDoc && (
        <ModalShell
          title="Registrar documento no projeto"
          onClose={() => setShowNewDoc(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewDoc(false)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" form="proj-new-doc-form" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar documento'}
              </Button>
            </>
          }
        >
          <form id="proj-new-doc-form" onSubmit={handleCreateDocument} className="space-y-3">
            <Field label="Nome do documento" htmlFor="pd-name" required>
              <Input
                id="pd-name"
                value={docForm.name}
                onChange={(e) => setDocForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex.: Matrícula atualizada"
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Categoria" htmlFor="pd-cat">
                <Select
                  id="pd-cat"
                  value={docForm.category}
                  onChange={(e) =>
                    setDocForm((f) => ({
                      ...f,
                      category: e.target.value as PropertyDocumentCategory,
                    }))
                  }
                >
                  {(Object.keys(DOCUMENT_CATEGORY_LABELS) as PropertyDocumentCategory[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {DOCUMENT_CATEGORY_LABELS[cat]}
                      </option>
                    ),
                  )}
                </Select>
              </Field>
              <Field label="Imóvel" htmlFor="pd-prop" required>
                <Select
                  id="pd-prop"
                  value={docForm.propertyId || scoped.properties[0]?.id || ''}
                  onChange={(e) => setDocForm((f) => ({ ...f, propertyId: e.target.value }))}
                  required
                >
                  {scoped.properties.length === 0 && (
                    <option value="">Cadastre um imóvel primeiro</option>
                  )}
                  {scoped.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Arquivo (opcional)" htmlFor="pd-file">
              <input
                id="pd-file"
                type="file"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="block w-full text-[13px] text-[var(--text-secondary)]"
              />
            </Field>
            <Field label="Origem / fonte" htmlFor="pd-origin">
              <Input
                id="pd-origin"
                value={docForm.sourceOrigin}
                onChange={(e) => setDocForm((f) => ({ ...f, sourceOrigin: e.target.value }))}
                placeholder="Ex.: 2º CRI, Prefeitura, Cliente"
              />
            </Field>
            <Field label="Notas" htmlFor="pd-notes">
              <Textarea
                id="pd-notes"
                value={docForm.notes}
                onChange={(e) => setDocForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </form>
        </ModalShell>
      )}

    </div>
  );
}
