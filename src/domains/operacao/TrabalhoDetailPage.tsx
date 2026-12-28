import { ArrowLeft, Building2, User } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { InspectionWorkspace } from '../../components/InspectionWorkspace';
import { ReportWorkspace } from '../../components/ReportWorkspace';
import { ValuationWorkspace } from '../../components/ValuationWorkspace';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import {
  listCalculations,
  listFindings,
  listInspections,
  listPhotos,
  listReports,
  listSamples,
  updateJobPatch,
} from '../../lib/dataService';
import { buildDomainPath, type JobTab } from '../../lib/domainRoutes';
import { hasPermission } from '../../lib/rbac';
import { toUserFriendlyError } from '../../lib/userMessages';
import {
  MODALITY_LABELS,
  STATUS_LABELS,
  type CalculationRecord,
  type Client,
  type InspectionFinding,
  type InspectionRecord,
  type JobPhoto,
  type JobStatus,
  type MarketSample,
  type MemberRole,
  type Organization,
  type Professional,
  type Property,
  type ReportTemplate,
  type TechnicalJob,
  type TechnicalReport,
} from '../../types/domain';
import { JOB_STATUS_TONES } from './operacaoModel';
import { ContextualAssistantCard } from '../inteligencia/ContextualAssistantCard';

interface TrabalhoDetailPageProps {
  org: Organization;
  role: MemberRole;
  jobId: string;
  activeTab: JobTab;
  jobs: TechnicalJob[];
  clients: Client[];
  properties: Property[];
  professionals: Professional[];
  templates: ReportTemplate[];
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onQueueChanged: () => Promise<void>;
}

const TABS: Array<{ key: JobTab; label: string }> = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'vistoria', label: 'Vistoria' },
  { key: 'avaliacao', label: 'Avaliação e mercado' },
  { key: 'laudo', label: 'Laudo' },
];

export function TrabalhoDetailPage({
  org,
  role,
  jobId,
  activeTab,
  jobs,
  clients,
  properties,
  professionals,
  templates,
  onNavigate,
  onRefresh,
  onQueueChanged,
}: TrabalhoDetailPageProps) {
  const job = jobs.find((j) => j.id === jobId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [findings, setFindings] = useState<InspectionFinding[]>([]);
  const [photos, setPhotos] = useState<JobPhoto[]>([]);
  const [samples, setSamples] = useState<MarketSample[]>([]);
  const [calculations, setCalculations] = useState<CalculationRecord[]>([]);
  const [reports, setReports] = useState<TechnicalReport[]>([]);

  const loadWorkspaceData = useCallback(async () => {
    if (!job) return;
    const results = await Promise.allSettled([
      listInspections(org.id, job.id),
      listFindings(org.id, job.id),
      listPhotos(org.id, job.id),
      listSamples(org.id, job.id),
      listCalculations(org.id, job.id),
      listReports(org.id, job.id),
    ]);
    const [ins, fnd, pho, smp, cal, rep] = results;
    if (ins.status === 'fulfilled') setInspections(ins.value);
    if (fnd.status === 'fulfilled') setFindings(fnd.value);
    if (pho.status === 'fulfilled') setPhotos(pho.value);
    if (smp.status === 'fulfilled') setSamples(smp.value);
    if (cal.status === 'fulfilled') setCalculations(cal.value);
    if (rep.status === 'fulfilled') setReports(rep.value);
    const failed = results.filter((item) => item.status === 'rejected');
    setError(failed.length
      ? `Falha ao carregar ${failed.length} conjunto(s) de dados do trabalho. Atualize a página ou tente novamente.`
      : null);
  }, [org.id, job?.id]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  if (!job) {
    return (
      <EmptyState
        title="Trabalho técnico não encontrado"
        description="O trabalho solicitado não existe ou não pertence à organização ativa."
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

  const client = clients.find((c) => c.id === job.clientId);
  const property = properties.find((p) => p.id === job.propertyId);
  const responsible = professionals.find((p) => p.id === job.responsibleProfId);
  const canEditStatus = hasPermission(role, 'jobs.write');

  const goTab = (tab: JobTab) => {
    onNavigate(
      buildDomainPath({
        domain: 'operacao',
        kind: 'operacao_job_detail',
        jobId: job.id,
        tab,
      }),
    );
  };

  const handleStatusChange = async (status: JobStatus) => {
    setBusy(true);
    setError(null);
    try {
      await updateJobPatch(org.id, job.id, { status });
      await onRefresh();
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível atualizar a situação do trabalho.'));
    } finally {
      setBusy(false);
    }
  };

  const refreshAll = async () => {
    await Promise.all([loadWorkspaceData(), onRefresh()]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={job.title}
        description={`Modalidade do serviço: ${MODALITY_LABELS[job.modality]}${
          job.code ? ` · Código ${job.code}` : ''
        }`}
        meta={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge tone={JOB_STATUS_TONES[job.status]}>
              Situação do trabalho: {STATUS_LABELS[job.status]}
            </StatusBadge>
            {client && (
              <span className="inline-flex items-center gap-1 text-[13px] text-[var(--text-muted)]">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                {client.name}
              </span>
            )}
            {property && (
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    buildDomainPath({
                      domain: 'operacao',
                      kind: 'operacao_property_detail',
                      propertyId: property.id,
                      tab: 'visao_geral',
                    }),
                  )
                }
                className="inline-flex items-center gap-1 text-[13px] text-[var(--accent-primary-fg)] hover:underline cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                {property.title}
              </button>
            )}
          </div>
        }
        actions={
          canEditStatus ? (
            <Select
              aria-label="Alterar situação do trabalho"
              value={job.status}
              disabled={busy}
              onChange={(e) => void handleStatusChange(e.target.value as JobStatus)}
              className="min-w-[180px]"
            >
              {(Object.keys(STATUS_LABELS) as JobStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </Select>
          ) : undefined
        }
      />

      {error && (
        <AlertBanner tone="error" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      <div
        role="tablist"
        aria-label="Etapas do trabalho técnico"
        className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px"
      >
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => goTab(t.key)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'resumo' && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 p-6 space-y-4">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Contexto técnico
              </h2>
              <dl className="grid sm:grid-cols-2 gap-4 text-[14px]">
                <div>
                  <dt className="text-[var(--text-muted)]">Modalidade</dt>
                  <dd className="text-[var(--text-primary)] font-medium">
                    {MODALITY_LABELS[job.modality]}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Situação</dt>
                  <dd className="text-[var(--text-primary)] font-medium">
                    {STATUS_LABELS[job.status]}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Responsável técnico</dt>
                  <dd className="text-[var(--text-primary)] font-medium">
                    {responsible ? `${responsible.name} (${responsible.councilType} ${responsible.registrationNumber})` : 'Não atribuído'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Prazo previsto</dt>
                  <dd className="text-[var(--text-primary)] font-mono">{job.dueDate || '—'}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[var(--text-muted)]">Finalidade / objetivo</dt>
                  <dd className="text-[var(--text-secondary)]">
                    {job.purpose || job.objective || 'Não informado.'}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card className="lg:col-span-5 p-6 space-y-3">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Andamento das entregas
              </h2>
              <div className="grid grid-cols-2 gap-3 text-[14px]">
                <button
                  type="button"
                  onClick={() => goTab('vistoria')}
                  className="rounded-xl border border-[var(--border-subtle)] p-4 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  <p className="text-[var(--text-muted)] text-[12px]">Vistoria</p>
                  <p className="text-[20px] font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                    {findings.length}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted)]">constatação(ões)</p>
                </button>
                <button
                  type="button"
                  onClick={() => goTab('avaliacao')}
                  className="rounded-xl border border-[var(--border-subtle)] p-4 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  <p className="text-[var(--text-muted)] text-[12px]">Amostras</p>
                  <p className="text-[20px] font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                    {samples.length}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {calculations.length} cálculo(s)
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => goTab('laudo')}
                  className="col-span-2 rounded-xl border border-[var(--border-subtle)] p-4 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  <p className="text-[var(--text-muted)] text-[12px]">Laudo / Parecer</p>
                  <p className="text-[16px] font-semibold text-[var(--text-primary)] mt-1">
                    {reports.length > 0
                      ? `${reports[0].title} (v${reports[0].activeVersion})`
                      : 'Nenhuma minuta iniciada'}
                  </p>
                </button>
              </div>
            </Card>
          </div>

          <ContextualAssistantCard
            orgId={org.id}
            contextLabel={job.title}
            suggestedQuery={`${MODALITY_LABELS[job.modality]} ${property?.city ?? ''} NBR 14653 NBR 13752`}
            onOpenIntelligence={() => onNavigate('/inteligencia/conversas')}
            onOpenLibrary={() => onNavigate('/conhecimento/biblioteca')}
          />
        </div>
      )}

      {activeTab === 'vistoria' && (
        <InspectionWorkspace
          orgId={org.id}
          job={job}
          inspections={inspections}
          findings={findings}
          photos={photos}
          canDelete={hasPermission(role, 'jobs.delete')}
          onRefresh={refreshAll}
          onQueueChanged={onQueueChanged}
        />
      )}

      {activeTab === 'avaliacao' && (
        <ValuationWorkspace
          orgId={org.id}
          job={job}
          property={property}
          samples={samples}
          calculations={calculations}
          canWrite={hasPermission(role, 'valuation.execute')}
          onRefresh={refreshAll}
        />
      )}

      {activeTab === 'laudo' && (
        <ReportWorkspace
          org={org}
          role={role}
          job={job}
          client={client}
          property={property}
          responsible={responsible}
          templates={templates}
          reports={reports}
          samples={samples}
          calculations={calculations}
          findings={findings}
          photos={photos}
          onRefresh={refreshAll}
        />
      )}
    </div>
  );
}
