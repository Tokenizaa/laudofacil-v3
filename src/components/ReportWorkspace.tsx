import { Download, FileCheck2, Lock, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDefaultTemplateForModality } from '../data/nativeTemplates';
import { generateTechnicalReportPdf } from '../engine/reportPdfEngine';
import { validateReportReadinessForEmission } from '../engine/dossierIntelligence';
import { discardUnissuedReportPdf, finalizeIssuedReportPdf, issueReportVersion, listReportVersions, listPropertyDocuments, listReports, saveReport, storeIssuedReportPdf } from '../lib/dataService';
import { hasPermission } from '../lib/rbac';
import { computeSha256Hex, loadOriginalFileBlob, triggerBrowserDownload } from '../lib/fileStorage';
import {
  REPORT_STATUS_LABELS,
  type CalculationRecord,
  type Client,
  type InspectionFinding,
  type JobPhoto,
  type MarketSample,
  type MemberRole,
  type Organization,
  type Professional,
  type Property,
  type ReportSectionContent,
  type ReportTemplate,
  type ReportVersion,
  type TechnicalJob,
  type TechnicalReport,
} from '../types/domain';

interface ReportWorkspaceProps {
  org: Organization;
  role: MemberRole;
  job: TechnicalJob;
  client?: Client;
  property?: Property;
  responsible?: Professional;
  templates: ReportTemplate[];
  reports: TechnicalReport[];
  samples: MarketSample[];
  calculations: CalculationRecord[];
  findings: InspectionFinding[];
  photos: JobPhoto[];
  onRefresh: () => Promise<void>;
}

export function ReportWorkspace({
  org,
  role,
  job,
  client,
  property,
  responsible,
  templates,
  reports,
  samples,
  calculations,
  findings,
  photos,
  onRefresh,
}: ReportWorkspaceProps) {
  const existing = reports[0];
  const defaultTemplate =
    templates.find((t) => t.id === (existing?.templateId || job.templateId)) ||
    getDefaultTemplateForModality(job.modality);

  const [selectedTemplateId, setSelectedTemplateId] = useState(defaultTemplate.id);
  const [title, setTitle] = useState(existing?.title ?? `${defaultTemplate.name} — ${job.title}`);
  const [sections, setSections] = useState<ReportSectionContent[]>(
    existing?.sections ?? defaultTemplate.sections,
  );
  const [conclusions, setConclusions] = useState(existing?.conclusions ?? '');
  const [artRrt, setArtRrt] = useState(existing?.artRrtNumber ?? job.artRrtNumber ?? responsible?.defaultArtRrt ?? '');
  const [versions, setVersions] = useState<ReportVersion[]>([]);
  const [rectifyReason, setRectifyReason] = useState('');
  const [showRectify, setShowRectify] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canEditDraft = hasPermission(role, 'reports.edit_draft') && !existing?.locked;
  const canIssue = hasPermission(role, 'reports.approve_issue');

  useEffect(() => {
    if (existing) {
      setTitle(existing.title);
      setSections(existing.sections ?? defaultTemplate.sections);
      setConclusions(existing.conclusions ?? '');
      setArtRrt(existing.artRrtNumber ?? '');
      listReportVersions(org.id, job.id, existing.id).then(setVersions).catch(() => {});
    }
  }, [existing?.id, existing?.activeVersion, org.id, job.id]);

  const handleApplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (tpl && !existing?.locked) {
      setSections(tpl.sections.map((s) => ({ ...s })));
      setTitle(`${tpl.name} — ${job.title}`);
    }
  };

  const handleSaveDraft = async (nextStatus?: TechnicalReport['status']) => {
    const tpl = templates.find((t) => t.id === selectedTemplateId) || defaultTemplate;
    setSaving(true);
    setFeedback(null);
    try {
      await saveReport(
        org.id,
        job.id,
        {
          title: title.trim(),
          templateId: existing?.templateId || tpl.id,
          templateVersion: existing?.templateVersion || tpl.version,
          normativeEdition: existing?.normativeEdition || tpl.normativeEdition,
          status: nextStatus ?? existing?.status ?? 'rascunho',
          activeVersion: existing?.activeVersion ?? 1,
          locked: existing?.locked ?? false,
          sections,
          responsibleName: responsible?.name || existing?.responsibleName || '',
          responsibleCouncil: responsible
            ? `${responsible.councilType} ${responsible.registrationNumber}`
            : existing?.responsibleCouncil || '',
          artRrtNumber: artRrt.trim() || undefined,
          conclusions,
        },
        existing?.id,
      );
      setFeedback(nextStatus === 'em_revisao' ? 'Laudo enviado para revisão técnica.' : 'Rascunho do laudo salvo.');
      await onRefresh();
    } catch (err) {
      console.error(err);
      setFeedback('Erro ao salvar laudo.');
    } finally {
      setSaving(false);
    }
  };

  const handleIssue = async (nextStatus: 'emitido' | 'retificado', reason: string) => {
    if (!existing) { setFeedback('Salve o rascunho antes de emitir a versão imutável.'); return; }
    setSaving(true); setFeedback(null);
    const versionNumber = nextStatus === 'emitido' ? 1 : existing.activeVersion + 1;
    let stagedDocumentId: string | null = null;
    let versionIssued = false;
    try {
      const tpl = templates.find((t) => t.id === selectedTemplateId) || defaultTemplate;
      const reportId = await saveReport(org.id, job.id, {
        title: title.trim(), templateId: existing.templateId || tpl.id, templateVersion: existing.templateVersion || tpl.version,
        normativeEdition: existing.normativeEdition || tpl.normativeEdition, status: existing.status, activeVersion: existing.activeVersion,
        locked: false, sections, responsibleName: responsible?.name || existing.responsibleName || '',
        responsibleCouncil: responsible ? `${responsible.councilType} ${responsible.registrationNumber}` : existing.responsibleCouncil || '',
        artRrtNumber: artRrt.trim() || undefined, conclusions,
      }, existing.id);
      const persistedReport = (await listReports(org.id, job.id)).find((item) => item.id === reportId);
      if (!persistedReport) throw new Error('Não foi possível confirmar o rascunho salvo antes da emissão.');
      const readiness = { property, samples, hasSavedCalculation: calculations.length > 0, valuationMethod: job.valuationMethod ?? calculations[0]?.method, modality: job.modality, findingsCount: findings.length, photoCount: photos.length };
      const readinessResult = validateReportReadinessForEmission(readiness);
      if (!readinessResult.ready) { setFeedback(`Emissão bloqueada: ${readinessResult.blockers.join(' ')}`); return; }
      const issuedReport: TechnicalReport = { ...persistedReport, status: nextStatus, activeVersion: versionNumber, locked: true };
      const documents = property ? await listPropertyDocuments(org.id, property.id) : [];
      const issuedPdf = await generateTechnicalReportPdf({ organization: org, job, report: issuedReport, client, property, samples, calculations, findings, photos, documents });
      const inputPayload = JSON.stringify({ organizationId: org.id, job, report: issuedReport, client, property, samples, calculations, findings, photos, documents });
      const inputSha256 = await computeSha256Hex(new Blob([inputPayload], { type: 'application/json' }));
      if (!inputSha256) throw new Error('Não foi possível calcular o hash de proveniência do laudo.');
      stagedDocumentId = await storeIssuedReportPdf(org.id, job.id, property?.id, reportId, versionNumber, issuedPdf.output('blob'), inputSha256);
      await issueReportVersion(org.id, job.id, persistedReport, nextStatus, reason, readiness);
      versionIssued = true;
      await finalizeIssuedReportPdf(org.id, stagedDocumentId);
      setShowRectify(false); setRectifyReason('');
      setFeedback(nextStatus === 'emitido' ? 'Laudo emitido, PDF preservado no Storage e disponível para download.' : 'Nova versão retificadora emitida, com PDF original preservado.');
      await onRefresh();
    } catch (err) {
      if (stagedDocumentId && !versionIssued) {
        try { await discardUnissuedReportPdf(org.id, stagedDocumentId, existing.id, versionNumber); }
        catch (cleanupError) { console.error('Falha ao limpar PDF de emissão não concluída:', cleanupError); }
      }
      console.error(err);
      setFeedback(versionIssued
        ? 'A versão foi emitida e o PDF original está preservado; houve uma falha ao atualizar a ficha documental. Atualize os dados e tente novamente.'
        : err instanceof Error ? `Não foi possível emitir o laudo: ${err.message}` : 'Sem permissão ou erro ao emitir versão do laudo.');
    } finally { setSaving(false); }
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setFeedback(null);
    try {
      const tpl = templates.find((t) => t.id === selectedTemplateId) || defaultTemplate;
      const reportObj: TechnicalReport = existing ?? { id: 'preview', title, templateId: tpl.id, templateVersion: tpl.version, normativeEdition: tpl.normativeEdition, status: 'rascunho', activeVersion: 1, locked: false, sections, responsibleName: responsible?.name, responsibleCouncil: responsible ? `${responsible.councilType} ${responsible.registrationNumber}` : undefined, artRrtNumber: artRrt, conclusions, createdBy: '' };
      const documents = property ? await listPropertyDocuments(org.id, property.id) : [];
      const safeName = (job.code || 'laudo').replace(/[^a-zA-Z0-9_-]/g, '_');
      if (existing?.locked) {
        const issuedFile = documents.find((doc) =>
          doc.reportId === existing.id && doc.versionNumber === existing.activeVersion &&
          doc.storagePath && doc.storageBackend !== 'metadata_only'
        );
        if (!issuedFile?.storagePath) {
          throw new Error('O PDF original desta versão emitida não foi localizado no dossiê. Não será gerada uma cópia substituta de uma versão imutável.');
        }
        const original = await loadOriginalFileBlob({
          storageBackend: issuedFile.storageBackend,
          storagePath: issuedFile.storagePath,
        });
        triggerBrowserDownload(original, issuedFile.originalFileName || `LAUDO_${safeName}_v${existing.activeVersion}.pdf`);
        setFeedback(`PDF original do laudo emitido v${existing.activeVersion} baixado.`);
        return;
      }
      const pdf = await generateTechnicalReportPdf({
        organization: org, job, report: reportObj, client, property, samples, calculations, findings, photos, documents,
      });
      triggerBrowserDownload(pdf.output('blob'), `LAUDO_PREVIA_${safeName}_v${reportObj.activeVersion}.pdf`);
      setFeedback('Prévia do laudo PDF baixada. Esta versão ainda não está emitida oficialmente.');
    } catch (err) { console.error(err); setFeedback(err instanceof Error ? `Falha ao gerar PDF: ${err.message}` : 'Falha ao gerar PDF do laudo.'); }
    finally { setExportingPdf(false); }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[14px] text-[var(--text-muted)]">
            Status: {existing ? REPORT_STATUS_LABELS[existing.status] : 'Não salvo'} · Versão v{existing?.activeVersion ?? 1} · Modelo {existing?.templateId || selectedTemplateId}
            {existing?.locked ? ' · Bloqueado (imutável)' : ''}
          </p>
          <p className="text-[14px] text-[var(--text-muted)]">{existing?.normativeEdition || defaultTemplate.normativeEdition}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEditDraft && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDraft()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Salvar rascunho
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDraft('em_revisao')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                Enviar para revisão
              </button>
            </>
          )}
          {canIssue && existing && !existing.locked && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleIssue('emitido', 'Emissão oficial aprovada pelo revisor/administrador.')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#115E37] px-3.5 py-2 text-[14px] font-medium text-white hover:bg-[#0D4A2B] cursor-pointer"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Emitir versão imutável
            </button>
          )}
          {canIssue && existing?.locked && (
            <button
              type="button"
              onClick={() => setShowRectify(!showRectify)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--status-warning-fg)] hover:brightness-95 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retificar
            </button>
          )}
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingPdf ? 'Gerando PDF...' : existing?.locked ? 'Baixar laudo em PDF' : 'Baixar prévia do laudo'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-[var(--status-info-border)] bg-[var(--accent-primary-soft)] px-4 py-2.5 text-[14px] font-medium text-[var(--accent-primary-soft-fg)]">
          {feedback}
        </div>
      )}

      {showRectify && (
        <div className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] p-4 space-y-3">
          <p className="text-[14px] font-semibold text-[var(--status-warning-fg)]">Registrar retificação em nova versão imutável</p>
          <input
            value={rectifyReason}
            onChange={(e) => setRectifyReason(e.target.value)}
            placeholder="Justificativa técnica da retificação *"
            className="w-full rounded-lg border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-2 text-[14px]"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowRectify(false)} className="text-[14px] text-[var(--text-muted)] px-3 py-1.5 cursor-pointer">Cancelar</button>
            <button
              type="button"
              disabled={!rectifyReason.trim() || saving}
              onClick={() => handleIssue('retificado', rectifyReason.trim())}
              className="rounded-lg bg-[#9A5B0B] px-4 py-1.5 text-[14px] font-medium text-white hover:bg-[#7D4908] disabled:opacity-50 cursor-pointer"
            >
              Emitir retificação v{(existing?.activeVersion ?? 1) + 1}
            </button>
          </div>
        </div>
      )}

      {/* Header fields */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-[14px] text-[var(--text-muted)] mb-1">Modelo documental</label>
          <select
            disabled={!!existing}
            value={selectedTemplateId}
            onChange={(e) => handleApplyTemplate(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[15px] disabled:bg-[var(--bg-surface-subtle)]"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (v{t.version})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[14px] text-[var(--text-muted)] mb-1">Título do documento</label>
          <input
            disabled={!canEditDraft}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[15px] disabled:bg-[var(--bg-surface-subtle)]"
          />
        </div>
        <div>
          <label className="block text-[14px] text-[var(--text-muted)] mb-1">ART / RRT</label>
          <input
            disabled={!canEditDraft}
            value={artRrt}
            onChange={(e) => setArtRrt(e.target.value)}
            placeholder="Número da anotação"
            className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[15px] font-mono disabled:bg-[var(--bg-surface-subtle)]"
          />
        </div>
      </div>

      {/* Sections editor */}
      <div className="space-y-3">
        {sections.map((sec, idx) => (
          <div key={sec.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {sec.number}. {sec.title}
              </h4>
              {sec.autoSource && (
                <span className="text-[13px] text-[var(--text-muted)]">
                  Preenchimento automático no PDF ({sec.autoSource.replace(/_/g, ' ')})
                </span>
              )}
            </div>
            <textarea
              rows={3}
              disabled={!canEditDraft}
              value={sec.content}
              onChange={(e) => {
                const copy = [...sections];
                copy[idx] = { ...sec, content: e.target.value };
                setSections(copy);
              }}
              className="w-full rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[15px] text-[var(--text-secondary)] leading-relaxed disabled:bg-[var(--bg-surface-subtle)]"
            />
          </div>
        ))}

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
          <h4 className="text-[15px] font-semibold text-[var(--text-primary)]">Síntese conclusiva final</h4>
          <textarea
            rows={4}
            disabled={!canEditDraft}
            value={conclusions}
            onChange={(e) => setConclusions(e.target.value)}
            placeholder="Redija a conclusão técnica fundamentada exclusiva do responsável técnico..."
            className="w-full rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[15px] text-[var(--text-secondary)] leading-relaxed disabled:bg-[var(--bg-surface-subtle)]"
          />
        </div>
      </div>

      {/* Immutable Version History */}
      {versions.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h4 className="text-[15px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--text-muted)]" />
            Histórico imutável de versões emitidas
          </h4>
          <div className="divide-y divide-[var(--border-subtle)]">
            {versions.map((v) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between text-[14px]">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    Versão v{v.versionNumber} · {v.status === 'emitido' ? 'Emitido' : 'Retificado'}
                  </p>
                  <p className="text-[var(--text-muted)]">{v.snapshotReason || 'Emissão registrada'}</p>
                </div>
                <span className="font-mono text-[var(--text-muted)]">{v.templateId} v{v.templateVersion}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
