import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileArchive,
  FileDown,
  Plus,
  Save,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PropertyMarketResearchSection } from '../../components/PropertyMarketResearchSection';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/DesignSystem';
import {
  createPropertyDocument,
  listCalculations,
  listFindings,
  listInspections,
  listPhotos,
  listPropertyHistory,
  listReportVersions,
  listReports,
  listPropertyResearchCandidates,
  listPropertyResearchRuns,
  saveJob,
  saveProperty,
} from '../../lib/dataService';
import { buildDomainPath, type PropertyTab } from '../../lib/domainRoutes';
import { triggerBrowserDownload, uploadOriginalFile } from '../../lib/fileStorage';
import { buildDossierZip, generateConsolidatedDossierPdf } from '../../engine/dossierExportEngine';
import { toUserFriendlyError } from '../../lib/userMessages';
import {
  BRAZILIAN_STATES,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CONFERENCE_LABELS,
  HISTORY_EVENT_LABELS,
  MODALITY_LABELS,
  STATUS_LABELS,
  type MarketListingCandidate,
  type Organization,
  type Property,
  type PropertyDocument,
  type PropertyDocumentCategory,
  type PropertyEvidence,
  type PropertyHistoryEvent,
  type PropertyResearchRun,
  type TechnicalJob,
} from '../../types/domain';
import { computePropertyDossierProgress, JOB_STATUS_TONES } from './operacaoModel';

interface ImovelDetailPageProps {
  org: Organization;
  orgId: string;
  propertyId: string;
  activeTab: PropertyTab;
  properties: Property[];
  jobs: TechnicalJob[];
  documents: PropertyDocument[];
  evidence: PropertyEvidence[];
  canWriteProperty: boolean;
  canWriteDocument: boolean;
  canExportDossier: boolean;
  canCreateJob: boolean;
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
}

const TABS: Array<{ key: PropertyTab; label: string }> = [
  { key: 'visao_geral', label: 'Visão geral' },
  { key: 'identificacao', label: 'Identificação' },
  { key: 'caracterizacao', label: 'Caracterização' },
  { key: 'documentacao', label: 'Documentação' },
  { key: 'pesquisa', label: 'Pesquisa de mercado' },
  { key: 'dossie', label: 'Dossiê' },
  { key: 'historico', label: 'Histórico' },
];

export function ImovelDetailPage({
  org,
  orgId,
  propertyId,
  activeTab,
  properties,
  jobs,
  documents,
  evidence,
  canWriteProperty,
  canWriteDocument,
  canExportDossier,
  canCreateJob,
  onNavigate,
  onRefresh,
}: ImovelDetailPageProps) {
  const property = properties.find((p) => p.id === propertyId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'zip' | null>(null);

  const [history, setHistory] = useState<PropertyHistoryEvent[]>([]);
  const [researchRuns, setResearchRuns] = useState<PropertyResearchRun[]>([]);
  const [researchCandidates, setResearchCandidates] = useState<MarketListingCandidate[]>([]);

  // Form states
  const [idForm, setIdForm] = useState({
    title: '',
    category: 'urbano' as 'urbano' | 'rural',
    propertyType: '',
    address: '',
    neighborhood: '',
    city: '',
    state: 'SP',
    zipCode: '',
    matricula: '',
    cartorio: '',
    ownerName: '',
  });
  const [charForm, setCharForm] = useState({
    landArea: '',
    builtArea: '',
    privateArea: '',
    ruralAreaHa: '',
    constructiveStandard: '',
    conservationState: '',
    apparentAge: '',
    bedrooms: '',
    bathrooms: '',
    parkingSpaces: '',
    notes: '',
  });

  // Quick document add
  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState<PropertyDocumentCategory>('matricula_registro');
  const [docFile, setDocFile] = useState<File | null>(null);

  const loadPropertyDetails = useCallback(async () => {
    if (!property) return;
    try {
      const results = await Promise.allSettled([
        listPropertyHistory(orgId, property.id),
        listPropertyResearchRuns(orgId, property.id),
        listPropertyResearchCandidates(orgId, property.id),
      ]);
      const [h, r, c] = results;
      if (h.status === 'fulfilled') setHistory(h.value);
      if (r.status === 'fulfilled') setResearchRuns(r.value);
      if (c.status === 'fulfilled') setResearchCandidates(c.value);
      const failed = results.filter((item) => item.status === 'rejected');
      if (failed.length) setError(`Falha ao carregar ${failed.length} conjunto(s) de dados do imóvel. Atualize a página ou tente novamente.`);
    } catch (err) {
      setError(toUserFriendlyError(err, 'Falha ao carregar os dados complementares do imóvel.'));
    }
  }, [orgId, property?.id]);

  useEffect(() => {
    void loadPropertyDetails();
  }, [loadPropertyDetails]);

  useEffect(() => {
    if (!property) return;
    setIdForm({
      title: property.title,
      category: property.category,
      propertyType: property.propertyType,
      address: property.address ?? '',
      neighborhood: property.neighborhood ?? '',
      city: property.city,
      state: property.state,
      zipCode: property.zipCode ?? '',
      matricula: property.matricula ?? '',
      cartorio: property.cartorio ?? '',
      ownerName: property.ownerName ?? '',
    });
    setCharForm({
      landArea: property.landArea !== undefined ? String(property.landArea) : '',
      builtArea: property.builtArea !== undefined ? String(property.builtArea) : '',
      privateArea: property.privateArea !== undefined ? String(property.privateArea) : '',
      ruralAreaHa: property.ruralAreaHa !== undefined ? String(property.ruralAreaHa) : '',
      constructiveStandard: property.constructiveStandard ?? '',
      conservationState: property.conservationState ?? '',
      apparentAge: property.apparentAge !== undefined ? String(property.apparentAge) : '',
      bedrooms: property.bedrooms !== undefined ? String(property.bedrooms) : '',
      bathrooms: property.bathrooms !== undefined ? String(property.bathrooms) : '',
      parkingSpaces: property.parkingSpaces !== undefined ? String(property.parkingSpaces) : '',
      notes: property.notes ?? '',
    });
  }, [property?.id, property?.updatedAt]);

  if (!property) {
    return (
      <EmptyState
        title="Imóvel não encontrado"
        description="O imóvel solicitado não existe ou não pertence à organização ativa."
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

  const propJobs = jobs.filter((j) => j.propertyId === property.id);
  const propDocs = documents.filter((d) => d.propertyId === property.id);
  const propEvidence = evidence.filter((e) => e.propertyId === property.id);
  const valuationJobs = propJobs.filter(
    (j) => j.modality === 'avaliacao_urbana' || j.modality === 'avaliacao_rural',
  );
  const progress = computePropertyDossierProgress({
    property,
    jobs: propJobs,
    documents: propDocs,
    evidence: propEvidence,
  });

  const goTab = (tab: PropertyTab) => {
    onNavigate(
      buildDomainPath({
        domain: 'operacao',
        kind: 'operacao_property_detail',
        propertyId: property.id,
        tab,
      }),
    );
  };

  const toNum = (v: string): number | undefined => {
    if (!v.trim()) return undefined;
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  };

  const handleSaveIdentification = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const {
        id: _id,
        createdBy: _createdBy,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        ...editableProperty
      } = property;
      await saveProperty(
        orgId,
        {
          ...editableProperty,
          title: idForm.title.trim(),
          category: idForm.category,
          propertyType: idForm.propertyType.trim(),
          address: idForm.address.trim() || undefined,
          neighborhood: idForm.neighborhood.trim() || undefined,
          city: idForm.city.trim(),
          state: idForm.state,
          zipCode: idForm.zipCode.trim() || undefined,
          matricula: idForm.matricula.trim() || undefined,
          cartorio: idForm.cartorio.trim() || undefined,
          ownerName: idForm.ownerName.trim() || undefined,
        },
        property.id,
      );
      await onRefresh();
      await loadPropertyDetails();
      setFeedback('Identificação do imóvel salva.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao salvar identificação.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCharacterization = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const {
        id: _id,
        createdBy: _createdBy,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        ...editableProperty
      } = property;
      await saveProperty(
        orgId,
        {
          ...editableProperty,
          landArea: toNum(charForm.landArea),
          builtArea: toNum(charForm.builtArea),
          privateArea: toNum(charForm.privateArea),
          ruralAreaHa: toNum(charForm.ruralAreaHa),
          constructiveStandard: charForm.constructiveStandard.trim() || undefined,
          conservationState: charForm.conservationState.trim() || undefined,
          apparentAge: toNum(charForm.apparentAge),
          bedrooms: toNum(charForm.bedrooms),
          bathrooms: toNum(charForm.bathrooms),
          parkingSpaces: toNum(charForm.parkingSpaces),
          notes: charForm.notes.trim() || undefined,
        },
        property.id,
      );
      await onRefresh();
      await loadPropertyDetails();
      setFeedback('Caracterização do imóvel salva.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao salvar caracterização.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) return;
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
          propertyId: property.id,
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
      await createPropertyDocument(orgId, property.id, {
        projectId: property.projectId,
        name: docName.trim(),
        category: docCategory,
        conferenceStatus: 'pendente',
        ...uploadMeta,
      });
      setDocName('');
      setDocFile(null);
      await onRefresh();
      await loadPropertyDetails();
      setFeedback('Documento adicionado ao dossiê do imóvel.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao adicionar documento.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadDossierPdf = async () => {
    if (!canExportDossier) return;
    setExporting('pdf');
    setError(null);
    setFeedback(null);
    try {
      const pdf = await generateConsolidatedDossierPdf({
        organization: org,
        property,
        documents: propDocs,
        evidence: propEvidence,
        jobs: propJobs,
      });
      const fileName = `DOSSIÊ_${property.code || property.id}_${new Date().toISOString().slice(0, 10)}.pdf`
        .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_');
      triggerBrowserDownload(pdf.output('blob'), fileName);
      setFeedback('Dossiê PDF gerado e baixado.');
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível gerar o PDF do dossiê.'));
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadDossierZip = async () => {
    if (!canExportDossier) return;
    setExporting('zip');
    setError(null);
    setFeedback(null);
    try {
      const technicalArtifacts = await Promise.all(propJobs.map(async (job) => {
        const [inspections, findings, photos, calculations, reports] = await Promise.all([
          listInspections(orgId, job.id),
          listFindings(orgId, job.id),
          listPhotos(orgId, job.id),
          listCalculations(orgId, job.id),
          listReports(orgId, job.id),
        ]);
        const reportVersions = reports[0]
          ? await listReportVersions(orgId, job.id, reports[0].id)
          : [];
        return { job, inspections, findings, photos, calculations, reports, reportVersions };
      }));
      const result = await buildDossierZip({
        property,
        documents: propDocs,
        evidence: propEvidence,
        technicalArtifacts,
        includeIdentificationSummary: true,
      });
      triggerBrowserDownload(result.blob, result.fileName);
      const skipped = result.skippedItems.length;
      setFeedback(`Dossiê ZIP baixado: ${result.packedCount} item(ns) incluído(s)${skipped ? `; ${skipped} item(ns) sem arquivo recuperável, detalhados no índice` : ''}.`);
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível gerar o pacote ZIP do dossiê.'));
    } finally {
      setExporting(null);
    }
  };

  const handleCreateValuationJob = async () => {
    if (!canCreateJob) return;
    setBusy(true);
    setError(null);
    try {
      const id = await saveJob(orgId, {
        projectId: property.projectId,
        clientId: property.clientId,
        propertyId: property.id,
        title: `Avaliação — ${property.title}`,
        modality: property.category === 'rural' ? 'avaliacao_rural' : 'avaliacao_urbana',
        status: 'planejamento',
      });
      await onRefresh();
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_job_detail',
          jobId: id,
          tab: 'avaliacao',
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao criar trabalho de avaliação.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={property.title}
        description={`${property.category === 'urbano' ? 'Urbano' : 'Rural'} · ${property.propertyType} · ${property.city}/${property.state}`}
        actions={
          canCreateJob ? (
            <Button variant="primary" disabled={busy} onClick={() => void handleCreateValuationJob()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova avaliação
            </Button>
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

      <div className="lg:hidden">
        <label htmlFor="property-section" className="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]">
          Seção do imóvel
        </label>
        <Select
          id="property-section"
          value={activeTab}
          onChange={(e) => goTab(e.target.value as PropertyTab)}
          className="w-full"
        >
          {TABS.map((tab) => (
            <option key={tab.key} value={tab.key}>{tab.label}</option>
          ))}
        </Select>
      </div>

      <div
        role="tablist"
        aria-label="Seções do imóvel"
        className="hidden lg:flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px"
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
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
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

      {activeTab === 'visao_geral' && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 p-6 space-y-4">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Resumo do imóvel
              </h2>
              <ProgressBar value={progress.percent} label="Prontidão do dossiê" />
              <dl className="grid sm:grid-cols-2 gap-3 text-[14px] pt-2">
                <div>
                  <dt className="text-[var(--text-muted)]">Endereço</dt>
                  <dd className="text-[var(--text-primary)] font-medium">{property.address || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Matrícula</dt>
                  <dd className="text-[var(--text-primary)] font-mono">{property.matricula || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Área privativa / construída</dt>
                  <dd className="text-[var(--text-primary)] font-medium">
                    {property.privateArea || property.builtArea || '—'}{' '}
                    {(property.privateArea || property.builtArea) ? 'm²' : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Documentos / Evidências</dt>
                  <dd className="text-[var(--text-primary)] font-medium">
                    {propDocs.length} doc(s) · {propEvidence.length} evidência(s)
                  </dd>
                </div>
              </dl>
            </Card>

            <Card className="lg:col-span-5 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[var(--accent-primary-fg)]" aria-hidden="true" />
                <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                  Trabalhos técnicos ({propJobs.length})
                </h2>
              </div>
              {propJobs.length === 0 ? (
                <p className="text-[14px] text-[var(--text-muted)]">
                  Nenhum trabalho vinculado a este imóvel ainda.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {propJobs.map((job) => (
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
                      className="w-full py-2.5 text-left hover:bg-[var(--bg-surface-hover)] rounded-md px-2 -mx-2 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                          {job.title}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)]">
                          {MODALITY_LABELS[job.modality]}
                        </p>
                      </div>
                      <StatusBadge tone={JOB_STATUS_TONES[job.status]} showIcon={false}>
                        {STATUS_LABELS[job.status]}
                      </StatusBadge>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>


        </div>
      )}

      {activeTab === 'identificacao' && (
        <Card className="p-6 max-w-3xl">
          <form onSubmit={handleSaveIdentification} className="space-y-4">
            <Field label="Título / identificação" htmlFor="imv-title" required>
              <Input
                id="imv-title"
                value={idForm.title}
                onChange={(e) => setIdForm((f) => ({ ...f, title: e.target.value }))}
                disabled={!canWriteProperty}
                required
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Categoria" htmlFor="imv-cat">
                <Select
                  id="imv-cat"
                  value={idForm.category}
                  disabled={!canWriteProperty}
                  onChange={(e) =>
                    setIdForm((f) => ({ ...f, category: e.target.value as 'urbano' | 'rural' }))
                  }
                >
                  <option value="urbano">Urbano</option>
                  <option value="rural">Rural</option>
                </Select>
              </Field>
              <Field label="Tipo" htmlFor="imv-type">
                <Input
                  id="imv-type"
                  value={idForm.propertyType}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, propertyType: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Endereço" htmlFor="imv-addr">
              <Input
                id="imv-addr"
                value={idForm.address}
                disabled={!canWriteProperty}
                onChange={(e) => setIdForm((f) => ({ ...f, address: e.target.value }))}
              />
            </Field>
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Bairro" htmlFor="imv-neigh">
                <Input
                  id="imv-neigh"
                  value={idForm.neighborhood}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, neighborhood: e.target.value }))}
                />
              </Field>
              <Field label="Cidade" htmlFor="imv-city" required>
                <Input
                  id="imv-city"
                  value={idForm.city}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, city: e.target.value }))}
                  required
                />
              </Field>
              <Field label="UF" htmlFor="imv-state">
                <Select
                  id="imv-state"
                  value={idForm.state}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, state: e.target.value }))}
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Matrícula" htmlFor="imv-mat">
                <Input
                  id="imv-mat"
                  value={idForm.matricula}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, matricula: e.target.value }))}
                />
              </Field>
              <Field label="Cartório" htmlFor="imv-cart">
                <Input
                  id="imv-cart"
                  value={idForm.cartorio}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, cartorio: e.target.value }))}
                />
              </Field>
              <Field label="Proprietário registral" htmlFor="imv-owner">
                <Input
                  id="imv-owner"
                  value={idForm.ownerName}
                  disabled={!canWriteProperty}
                  onChange={(e) => setIdForm((f) => ({ ...f, ownerName: e.target.value }))}
                />
              </Field>
            </div>
            {canWriteProperty && (
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" disabled={busy}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Salvando...' : 'Salvar identificação'}
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {activeTab === 'caracterizacao' && (
        <Card className="p-6 max-w-3xl">
          <form onSubmit={handleSaveCharacterization} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Field label="Área terreno (m²)" htmlFor="ch-land">
                <Input
                  id="ch-land"
                  value={charForm.landArea}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, landArea: e.target.value }))}
                />
              </Field>
              <Field label="Área construída (m²)" htmlFor="ch-built">
                <Input
                  id="ch-built"
                  value={charForm.builtArea}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, builtArea: e.target.value }))}
                />
              </Field>
              <Field label="Área privativa (m²)" htmlFor="ch-priv">
                <Input
                  id="ch-priv"
                  value={charForm.privateArea}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, privateArea: e.target.value }))}
                />
              </Field>
              <Field label="Área rural (ha)" htmlFor="ch-ha">
                <Input
                  id="ch-ha"
                  value={charForm.ruralAreaHa}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, ruralAreaHa: e.target.value }))}
                />
              </Field>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Padrão construtivo" htmlFor="ch-std">
                <Input
                  id="ch-std"
                  value={charForm.constructiveStandard}
                  disabled={!canWriteProperty}
                  onChange={(e) =>
                    setCharForm((f) => ({ ...f, constructiveStandard: e.target.value }))
                  }
                />
              </Field>
              <Field label="Estado de conservação" htmlFor="ch-cons">
                <Input
                  id="ch-cons"
                  value={charForm.conservationState}
                  disabled={!canWriteProperty}
                  onChange={(e) =>
                    setCharForm((f) => ({ ...f, conservationState: e.target.value }))
                  }
                />
              </Field>
              <Field label="Idade aparente (anos)" htmlFor="ch-age">
                <Input
                  id="ch-age"
                  value={charForm.apparentAge}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, apparentAge: e.target.value }))}
                />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Field label="Quartos" htmlFor="ch-bed">
                <Input
                  id="ch-bed"
                  value={charForm.bedrooms}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, bedrooms: e.target.value }))}
                />
              </Field>
              <Field label="Banheiros" htmlFor="ch-bath">
                <Input
                  id="ch-bath"
                  value={charForm.bathrooms}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, bathrooms: e.target.value }))}
                />
              </Field>
              <Field label="Vagas" htmlFor="ch-park">
                <Input
                  id="ch-park"
                  value={charForm.parkingSpaces}
                  disabled={!canWriteProperty}
                  onChange={(e) => setCharForm((f) => ({ ...f, parkingSpaces: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Observações técnicas" htmlFor="ch-notes">
              <Textarea
                id="ch-notes"
                value={charForm.notes}
                disabled={!canWriteProperty}
                onChange={(e) => setCharForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
            {canWriteProperty && (
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" disabled={busy}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Salvando...' : 'Salvar caracterização'}
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {activeTab === 'documentacao' && (
        <div className="space-y-4">
          {canWriteDocument && (
            <Card className="p-5">
              <form
                onSubmit={handleAddDocument}
                className="grid sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <Field label="Documento" htmlFor="imv-doc-name" required>
                    <Input
                      id="imv-doc-name"
                      value={docName}
                      onChange={(e) => setDocName(e.target.value)}
                      placeholder="Ex.: Certidão de ônus"
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Categoria" htmlFor="imv-doc-cat">
                    <Select
                      id="imv-doc-cat"
                      value={docCategory}
                      onChange={(e) =>
                        setDocCategory(e.target.value as PropertyDocumentCategory)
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
                </div>
                <div className="sm:col-span-3">
                  <Field label="Arquivo (opcional)" htmlFor="imv-doc-file">
                    <input
                      id="imv-doc-file"
                      type="file"
                      onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-[13px] text-[var(--text-secondary)]"
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary" disabled={busy} className="w-full">
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    Incluir
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
            {propDocs.length === 0 ? (
              <p className="p-6 text-[14px] text-[var(--text-muted)]">
                Nenhum documento anexado a este imóvel.
              </p>
            ) : (
              propDocs.map((doc) => (
                <div key={doc.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                      {doc.name}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {DOCUMENT_CATEGORY_LABELS[doc.category]} · {doc.includedDate || '—'}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      doc.conferenceStatus === 'conferido' || doc.conferenceStatus === 'emitido'
                        ? 'success'
                        : doc.conferenceStatus === 'inconsistente'
                          ? 'error'
                          : 'warning'
                    }
                  >
                    {DOCUMENT_CONFERENCE_LABELS[doc.conferenceStatus]}
                  </StatusBadge>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {activeTab === 'pesquisa' && (
        <PropertyMarketResearchSection
          orgId={orgId}
          property={property}
          valuationJobs={valuationJobs}
          runs={researchRuns}
          candidates={researchCandidates}
          canWrite={canWriteProperty}
          onReload={loadPropertyDetails}
          onCreateValuationJob={() => void handleCreateValuationJob()}
        />
      )}

      {activeTab === 'dossie' && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Dossiê técnico do imóvel
              </h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Exporte a ficha consolidada em PDF ou os arquivos e registros originais em ZIP.
              </p>
            </div>
            {canExportDossier && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={exporting !== null} onClick={() => void handleDownloadDossierPdf()}>
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  {exporting === 'pdf' ? 'Gerando PDF...' : 'Baixar dossiê PDF'}
                </Button>
                <Button variant="primary" disabled={exporting !== null} onClick={() => void handleDownloadDossierZip()}>
                  <FileArchive className="h-4 w-4" aria-hidden="true" />
                  {exporting === 'zip' ? 'Montando ZIP...' : 'Baixar dossiê completo (ZIP)'}
                </Button>
              </div>
            )}
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Checklist de completude
            </h3>
          <ProgressBar value={progress.percent} label="Completude atual" />
          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            {progress.items.map((item) => (
              <div
                key={item.key}
                className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] p-3.5"
              >
                <CheckCircle2
                  className={`h-5 w-5 shrink-0 ${
                    item.done ? 'text-[var(--status-success-fg)]' : 'text-[var(--text-muted)] opacity-50'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[14px] font-semibold text-[var(--text-primary)]">{item.label}</p>
                  <p className="text-[13px] text-[var(--text-muted)]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
          </div>
        </Card>
      )}

      {activeTab === 'historico' && (
        <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {history.length === 0 ? (
            <p className="p-6 text-[14px] text-[var(--text-muted)]">
              Nenhum evento registrado no histórico deste imóvel.
            </p>
          ) : (
            history.map((ev) => (
              <div key={ev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-semibold text-[var(--text-primary)]">{ev.title}</p>
                  <p className="text-[13px] text-[var(--text-muted)]">{ev.summary}</p>
                </div>
                <span className="text-[12px] text-[var(--text-muted)] shrink-0">
                  {HISTORY_EVENT_LABELS[ev.eventType]} · {ev.actorName || 'Sistema'}
                </span>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
