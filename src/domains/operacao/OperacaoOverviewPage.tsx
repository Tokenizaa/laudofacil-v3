import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  FolderKanban,
  FolderOpen,
  Plus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  ModalShell,
  PageHeader,
  StatusBadge,
  Textarea,
} from '../../components/ui/DesignSystem';
import { buildDomainPath } from '../../lib/domainRoutes';
import { toUserFriendlyError } from '../../lib/userMessages';
import {
  MODALITY_LABELS,
  STATUS_LABELS,
  type AuditLog,
  type BusinessProject,
  type Client,
  type Property,
  type PropertyDocument,
  type PropertyEvidence,
  type TechnicalJob,
} from '../../types/domain';
import {
  buildProjectScopeSummary,
  getClientsForProject,
  JOB_STATUS_TONES,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  type ProjectClientLink,
} from './operacaoModel';
import { createBusinessProjectWithClient, saveBusinessProject } from './projectService';

interface OperacaoOverviewPageProps {
  orgId: string;
  orgName: string;
  clients: Client[];
  projects: BusinessProject[];
  projectLinks: ProjectClientLink[];
  properties: Property[];
  jobs: TechnicalJob[];
  documents: PropertyDocument[];
  evidence: PropertyEvidence[];
  canCreateClient: boolean;
  canCreateProject: boolean;
  canCreateJob: boolean;
  canManageDemo: boolean;
  loadingDemo: boolean;
  onLoadDemo: () => Promise<void>;
  onNavigate: (path: string) => void;
  onOpenNewJobWizard: () => void;
  onRefresh: () => Promise<void>;
  auditLogs: AuditLog[];
  canViewActivity: boolean;
}

export function OperacaoOverviewPage({
  orgId,
  orgName,
  clients,
  projects,
  projectLinks,
  properties,
  jobs,
  documents,
  evidence,
  canCreateClient,
  canCreateProject,
  canCreateJob,
  canManageDemo,
  loadingDemo,
  onLoadDemo,
  onNavigate,
  onOpenNewJobWizard,
  onRefresh,
  auditLogs,
  canViewActivity,
}: OperacaoOverviewPageProps) {
  const [showNewProject, setShowNewProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeProjects = projects.filter((p) => ['planning', 'active', 'on_hold'].includes(p.status));
  const openJobs = jobs.filter((j) => !['emitido', 'retificado'].includes(j.status));
  const pendingDocs = documents.filter(
    (d) => d.conferenceStatus === 'pendente' || d.conferenceStatus === 'inconsistente',
  ).length;
  const unlinkedProperties = properties.filter((p) => !p.projectId);
  const unlinkedJobs = jobs.filter((j) => !j.projectId);
  const completedReports = jobs.filter((j) => j.status === 'emitido' || j.status === 'retificado');
  const waitingJobs = jobs.filter((j) => ['planejamento', 'revisao', 'aprovado'].includes(j.status));
  const projectsNeedingProperty = activeProjects.filter(
    (project) => !properties.some((property) => property.projectId === project.id),
  );
  const incompleteProperties = properties.filter(
    (property) => !property.address || !property.city || !property.state || !property.propertyType,
  );
  const pendingDocumentRecords = documents.filter(
    (document) => document.conferenceStatus === 'pendente' || document.conferenceStatus === 'inconsistente',
  );

  const allAttentionItems = [
    ...projectsNeedingProperty.map((project) => ({
      id: `project-${project.id}`,
      title: 'Projeto sem imóvel cadastrado',
      detail: project.name,
      href: buildDomainPath({ domain: 'operacao', kind: 'operacao_project_detail', projectId: project.id, tab: 'imoveis' }),
    })),
    ...incompleteProperties.map((property) => ({
      id: `property-${property.id}`,
      title: 'Cadastro do imóvel incompleto',
      detail: property.title,
      href: buildDomainPath({ domain: 'operacao', kind: 'operacao_property_detail', propertyId: property.id, tab: 'identificacao' }),
    })),
    ...waitingJobs.map((job) => ({
      id: `job-${job.id}`,
      title: job.status === 'revisao' ? 'Trabalho aguardando revisão' : job.status === 'aprovado' ? 'Laudo aprovado aguardando emissão' : 'Trabalho aguardando preparação',
      detail: job.title,
      href: buildDomainPath({ domain: 'operacao', kind: 'operacao_job_detail', jobId: job.id, tab: job.status === 'revisao' ? 'laudo' : 'resumo' }),
    })),
    ...pendingDocumentRecords.map((document) => {
      const property = properties.find((item) => item.id === document.propertyId);
      const project = projects.find((item) => item.id === document.projectId);
      const href = property
        ? buildDomainPath({ domain: 'operacao', kind: 'operacao_property_detail', propertyId: property.id, tab: 'documentacao' })
        : project
          ? buildDomainPath({ domain: 'operacao', kind: 'operacao_project_detail', projectId: project.id, tab: 'documentos' })
          : undefined;
      return {
        id: `document-${document.id}`,
        title: document.conferenceStatus === 'inconsistente' ? 'Documento com inconsistência' : 'Documento aguardando conferência',
        detail: document.name,
        href,
      };
    }),
  ];
  const attentionItems = allAttentionItems.slice(0, 8);

  const activityContext = (log: AuditLog): string => {
    const type = log.entityType.toLowerCase();
    if (type.includes('project')) {
      const project = projects.find((item) => item.id === log.entityId);
      if (project) {
        const linked = getClientsForProject(project.id, clients, projectLinks).map((item) => item.name).join(', ');
        return `${project.name}${linked ? ` · ${linked}` : ''} · ${PROJECT_STATUS_LABELS[project.status]}`;
      }
    }
    if (type.includes('client')) {
      return clients.find((item) => item.id === log.entityId)?.name || 'Cliente';
    }
    if (type.includes('property')) {
      const property = properties.find((item) => item.id === log.entityId);
      if (property) {
        const project = projects.find((item) => item.id === property.projectId);
        return project ? `${property.title} · ${project.name}` : property.title;
      }
    }
    if (type.includes('job')) {
      const job = jobs.find((item) => item.id === log.entityId);
      if (job) return `${job.title} · ${STATUS_LABELS[job.status]}`;
    }
    return log.entityType;
  };

  const upcomingDeadlines = [...openJobs]
    .filter((j) => Boolean(j.dueDate))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 6);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (projectName.trim().length < 2) {
      setError('Informe um nome com ao menos 2 caracteres para o projeto.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const projectInput = { name: projectName, description: projectDesc, status: 'active' as const };
      const id = selectedClientId
        ? await createBusinessProjectWithClient(orgId, projectInput, selectedClientId)
        : await saveBusinessProject(orgId, projectInput);
      await onRefresh();
      setShowNewProject(false);
      setProjectName('');
      setProjectDesc('');
      setSelectedClientId('');
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_project_detail',
          projectId: id,
          tab: 'visao_geral',
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível abrir o projeto.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Visão geral"
        description={`Acompanhe a operação de ${orgName} e veja o que precisa de atenção.`}
        actions={
          <>
            {canCreateClient && (
              <Button
                variant="secondary"
                onClick={() => onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_client_new' }))}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Novo cliente
              </Button>
            )}
            {canCreateProject && (
              <Button variant="secondary" onClick={() => setShowNewProject(true)}>
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
                Novo projeto
              </Button>
            )}
            {canCreateJob && (
              <Button
                variant="primary"
                onClick={() => openJobs[0]
                  ? onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_job_detail', jobId: openJobs[0].id, tab: 'resumo' }))
                  : onOpenNewJobWizard()}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {openJobs.length > 0 ? 'Continuar trabalho' : 'Novo trabalho'}
              </Button>
            )}
          </>
        }
      />

      <section aria-label="Situação geral">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <Card className="p-4 space-y-1">
            <p className="text-[13px] font-medium text-[var(--text-muted)]">Projetos em andamento</p>
            <p className="bt-kpi-value">{activeProjects.length}</p>
          </Card>
          <Card className="p-4 space-y-1">
            <p className="text-[13px] font-medium text-[var(--text-muted)]">Trabalhos em andamento</p>
            <p className="bt-kpi-value">{openJobs.length}</p>
          </Card>
          <Card className="p-4 space-y-1">
            <p className="text-[13px] font-medium text-[var(--text-muted)]">Aguardando ação</p>
            <p className="bt-kpi-value">{waitingJobs.length + pendingDocs}</p>
          </Card>
          <Card className="p-4 space-y-1">
            <p className="text-[13px] font-medium text-[var(--text-muted)]">Laudos concluídos</p>
            <p className="bt-kpi-value">{completedReports.length}</p>
          </Card>
          <Card className="p-4 space-y-1">
            <p className="text-[13px] font-medium text-[var(--text-muted)]">Pendências identificadas</p>
            <p className="bt-kpi-value">{allAttentionItems.length}</p>
          </Card>
        </div>
      </section>

      {clients.length === 0 && projects.length === 0 && jobs.length === 0 && (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" aria-hidden="true" />}
          title="Comece pela estrutura Cliente → Projeto"
          description="Cadastre seu primeiro cliente, abra um projeto contratado e centralize imóveis, trabalhos técnicos e documentação em um só lugar."
          action={
            <>
              {canCreateClient && (
                <Button
                  variant="primary"
                  onClick={() =>
                    onNavigate(
                      buildDomainPath({ domain: 'operacao', kind: 'operacao_client_new' }),
                    )
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Cadastrar primeiro cliente
                </Button>
              )}
              {canManageDemo && (
                <Button variant="secondary" disabled={loadingDemo} onClick={onLoadDemo}>
                  {loadingDemo ? 'Carregando...' : 'Carregar dados [DEMO]'}
                </Button>
              )}
            </>
          }
        />
      )}

      <section className="grid xl:grid-cols-2 gap-5" aria-label="Acompanhamento da operação">
        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <AlertTriangle className="h-4 w-4 text-[var(--status-warning-fg)]" aria-hidden="true" />
            <div>
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Ações que exigem atenção</h2>
              <p className="text-[13px] text-[var(--text-muted)]">Pendências calculadas a partir dos registros existentes.</p>
            </div>
          </div>
          {attentionItems.length === 0 ? (
            <p className="py-4 text-[14px] text-[var(--text-muted)]">Nenhuma pendência identificada nos registros carregados.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {attentionItems.map((item) => (
                item.href ? (
                  <button key={item.id} type="button" onClick={() => onNavigate(item.href!)}
                    className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] rounded-md px-2 -mx-2 cursor-pointer">
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium text-[var(--text-primary)]">{item.title}</span>
                      <span className="block text-[13px] text-[var(--text-muted)] truncate">{item.detail}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>
                ) : (
                  <div key={item.id} className="py-3 px-2">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">{item.title}</p>
                    <p className="text-[13px] text-[var(--text-muted)]">{item.detail}</p>
                  </div>
                )
              ))}
            </div>
          )}
        </Card>

        {canViewActivity && (
          <Card className="p-5 space-y-3">
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Atividade recente</h2>
              <p className="text-[13px] text-[var(--text-muted)]">Últimos registros de auditoria da organização.</p>
            </div>
            {auditLogs.length === 0 ? (
              <p className="py-4 text-[14px] text-[var(--text-muted)]">Nenhuma atividade registrada recentemente.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {auditLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-3">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">{log.summary}</p>
                    <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{activityContext(log)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </section>

      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
                Projetos em andamento
              </h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Cada projeto reúne seus clientes, imóveis, trabalhos e documentos.
              </p>
            </div>
            {canCreateProject && (
              <Button size="sm" variant="secondary" onClick={() => setShowNewProject(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Abrir projeto
              </Button>
            )}
          </div>

          {projects.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)] py-6">
              Nenhum projeto aberto até o momento. Abra um projeto para agrupar os imóveis e trabalhos técnicos do serviço contratado.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {projects.slice(0, 8).map((project) => {
                const scoped = buildProjectScopeSummary({
                  projectId: project.id,
                  properties,
                  jobs,
                  documents,
                  evidence,
                });
                const linkedClients = getClientsForProject(project.id, clients, projectLinks);
                const href = buildDomainPath({
                  domain: 'operacao',
                  kind: 'operacao_project_detail',
                  projectId: project.id,
                  tab: 'visao_geral',
                });
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => onNavigate(href)}
                    className="w-full py-3.5 px-2 -mx-2 rounded-lg text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                          {project.name}
                        </span>
                        <StatusBadge tone={PROJECT_STATUS_TONES[project.status]}>
                          {PROJECT_STATUS_LABELS[project.status]}
                        </StatusBadge>
                      </div>
                      <p className="text-[13px] text-[var(--text-muted)] mt-0.5 truncate">
                        {linkedClients.length > 0
                          ? linkedClients.map((c) => c.name).join(', ')
                          : 'Sem cliente vinculado'}{' '}
                        · {scoped.properties.length} imóvel(is) · {scoped.jobs.length} trabalho(s) ·{' '}
                        {scoped.documents.length} doc(s)
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-primary-fg)] shrink-0">
                      Abrir projeto <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 p-6 space-y-4">
          <div className="border-b border-[var(--border-subtle)] pb-3">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Prazos de trabalhos técnicos
            </h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              Próximas entregas ordenadas por data prevista.
            </p>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)] py-6">
              Sem trabalhos com prazo futuro em aberto.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {upcomingDeadlines.map((job) => {
                const href = buildDomainPath({
                  domain: 'operacao',
                  kind: 'operacao_job_detail',
                  jobId: job.id,
                  tab: 'resumo',
                });
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => onNavigate(href)}
                    className="w-full py-3 px-2 -mx-2 rounded-lg text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                        {job.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-[12px] text-[var(--text-muted)]">
                          {MODALITY_LABELS[job.modality]}
                        </span>
                        <StatusBadge tone={JOB_STATUS_TONES[job.status]} showIcon={false}>
                          {STATUS_LABELS[job.status]}
                        </StatusBadge>
                      </div>
                    </div>
                    <span className="text-[13px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                      {job.dueDate}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {(unlinkedProperties.length > 0 || unlinkedJobs.length > 0) && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <FolderOpen className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                Registros anteriores sem projeto vinculado
              </h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Registros preservados da base existente (`project_id` nulo) permanecem acessíveis diretamente.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {unlinkedProperties.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  Imóveis ({unlinkedProperties.length})
                </p>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg">
                  {unlinkedProperties.slice(0, 6).map((prop) => (
                    <button
                      key={prop.id}
                      type="button"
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
                      className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] text-[14px] cursor-pointer"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {prop.title}
                      </span>
                      <span className="text-[12px] text-[var(--text-muted)] shrink-0">
                        {prop.city}/{prop.state}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {unlinkedJobs.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  Trabalhos técnicos ({unlinkedJobs.length})
                </p>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg">
                  {unlinkedJobs.slice(0, 6).map((job) => (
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
                      className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] text-[14px] cursor-pointer"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {job.title}
                      </span>
                      <span className="text-[12px] text-[var(--text-muted)] shrink-0">
                        {STATUS_LABELS[job.status]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {showNewProject && (
        <ModalShell
          title="Abrir novo projeto"
          description="Um projeto agrupa cliente(s), imóveis, trabalhos técnicos e documentação do serviço contratado."
          onClose={() => setShowNewProject(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowNewProject(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={saving}
                type="submit"
                form="new-project-overview-form"
              >
                {saving ? 'Salvando...' : 'Criar projeto'}
              </Button>
            </>
          }
        >
          <form id="new-project-overview-form" onSubmit={handleCreateProject} className="space-y-4">
            {error && <AlertBanner tone="error">{error}</AlertBanner>}
            <Field label="Nome do projeto" htmlFor="prj-name" required>
              <Input
                id="prj-name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex.: Avaliação carteira residencial Centro"
                required
              />
            </Field>
            <Field label="Cliente principal (opcional)" htmlFor="prj-client">
              <select
                id="prj-client"
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="bt-input"
              >
                <option value="">Vincular posteriormente</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Escopo / observações" htmlFor="prj-desc">
              <Textarea
                id="prj-desc"
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                placeholder="Objetivo contratado, prazos gerais ou referências internas."
              />
            </Field>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
