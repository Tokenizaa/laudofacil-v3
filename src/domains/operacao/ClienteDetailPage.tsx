import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ClipboardCheck,
  FolderKanban,
  Plus,
  Save,
  Trash2,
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
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/DesignSystem';
import { deleteClient, saveClient } from '../../lib/dataService';
import { buildDomainPath } from '../../lib/domainRoutes';
import { toUserFriendlyError } from '../../lib/userMessages';
import {
  BRAZILIAN_STATES,
  MODALITY_LABELS,
  STATUS_LABELS,
  type BusinessProject,
  type Client,
  type Property,
  type PropertyDocument,
  type PropertyEvidence,
  type TechnicalJob,
} from '../../types/domain';
import {
  buildProjectScopeSummary,
  getProjectsForClient,
  JOB_STATUS_TONES,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  type ProjectClientLink,
} from './operacaoModel';
import { createBusinessProjectWithClient } from './projectService';

interface ClienteDetailPageProps {
  orgId: string;
  clientId: string;
  clients: Client[];
  projects: BusinessProject[];
  projectLinks: ProjectClientLink[];
  properties: Property[];
  jobs: TechnicalJob[];
  documents: PropertyDocument[];
  evidence: PropertyEvidence[];
  canWriteClient: boolean;
  canDeleteClient: boolean;
  canCreateProject: boolean;
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
}

export function ClienteDetailPage({
  orgId,
  clientId,
  clients,
  projects,
  projectLinks,
  properties,
  jobs,
  documents,
  evidence,
  canWriteClient,
  canDeleteClient,
  canCreateProject,
  onNavigate,
  onRefresh,
}: ClienteDetailPageProps) {
  const client = clients.find((c) => c.id === clientId);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [form, setForm] = useState({
    type: 'PF' as 'PF' | 'PJ',
    name: '',
    document: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: 'SP',
    notes: '',
  });

  useEffect(() => {
    if (client) {
      setForm({
        type: client.type,
        name: client.name,
        document: client.document ?? '',
        email: client.email ?? '',
        phone: client.phone ?? '',
        address: client.address ?? '',
        city: client.city ?? '',
        state: client.state ?? 'SP',
        notes: client.notes ?? '',
      });
    }
  }, [client?.id, client?.updatedAt]);

  if (!client) {
    return (
      <EmptyState
        title="Cliente não encontrado"
        description="O registro solicitado não existe ou não pertence à organização ativa."
        action={
          <Button
            variant="secondary"
            onClick={() => onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_clients' }))}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar para clientes
          </Button>
        }
      />
    );
  }

  const linkedProjects = getProjectsForClient(client.id, projects, projectLinks);
  const directProperties = properties.filter((p) => p.clientId === client.id);
  const directJobs = jobs.filter((j) => j.clientId === client.id);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError('Informe o nome do cliente.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveClient(
        orgId,
        {
          type: form.type,
          name: form.name.trim(),
          document: form.document.trim() || undefined,
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          address: form.address.trim() || undefined,
          city: form.city.trim() || undefined,
          state: form.state || undefined,
          notes: form.notes.trim() || undefined,
        },
        client.id,
      );
      await onRefresh();
      setEditing(false);
    } catch (err) {
      setError(toUserFriendlyError(err, 'Erro ao atualizar o cliente.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (projectName.trim().length < 2) {
      setError('Informe o nome do projeto.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await createBusinessProjectWithClient(orgId, {
        name: projectName,
        description: projectDesc,
        status: 'active',
      }, client.id, 'cliente');
      await onRefresh();
      setShowNewProject(false);
      setProjectName('');
      setProjectDesc('');
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_project_detail',
          projectId: id,
          tab: 'visao_geral',
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível criar o projeto.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      await deleteClient(orgId, client.id);
      await onRefresh();
      onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_clients' }));
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível remover o cliente.'));
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={client.name}
        description={`${client.type === 'PF' ? 'Pessoa Física' : 'Pessoa Jurídica'}${
          client.document ? ` · ${client.document}` : ''
        }`}
        actions={
          canCreateProject ? (
            <Button variant="primary" onClick={() => setShowNewProject(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo projeto
            </Button>
          ) : undefined
        }
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
              Dados cadastrais
            </h2>
            {!editing && (
              <div className="flex items-center gap-2 shrink-0">
                {canWriteClient && (
                  <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                    Editar
                  </Button>
                )}
                {canDeleteClient && (
                  <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remover
                  </Button>
                )}
              </div>
            )}
          </div>
          {editing ? (
            <form onSubmit={handleSave} className="space-y-3">
              <Field label="Tipo" htmlFor="edit-cli-type">
                <Select
                  id="edit-cli-type"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as 'PF' | 'PJ' }))}
                >
                  <option value="PF">Pessoa Física (PF)</option>
                  <option value="PJ">Pessoa Jurídica (PJ)</option>
                </Select>
              </Field>
              <Field label="Nome" htmlFor="edit-cli-name" required>
                <Input
                  id="edit-cli-name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </Field>
              <Field label={form.type === 'PF' ? 'CPF' : 'CNPJ'} htmlFor="edit-cli-doc">
                <Input
                  id="edit-cli-doc"
                  value={form.document}
                  onChange={(e) => setForm((f) => ({ ...f, document: e.target.value }))}
                />
              </Field>
              <Field label="E-mail" htmlFor="edit-cli-email">
                <Input
                  id="edit-cli-email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <Field label="Telefone" htmlFor="edit-cli-phone">
                <Input
                  id="edit-cli-phone"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </Field>
              <Field label="Endereço" htmlFor="edit-cli-addr">
                <Input
                  id="edit-cli-addr"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Field label="Cidade" htmlFor="edit-cli-city">
                    <Input
                      id="edit-cli-city"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    />
                  </Field>
                </div>
                <Field label="UF" htmlFor="edit-cli-uf">
                  <Select
                    id="edit-cli-uf"
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  >
                    {BRAZILIAN_STATES.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Observações" htmlFor="edit-cli-notes">
                <Textarea
                  id="edit-cli-notes"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
                <Button variant="primary" type="submit" disabled={saving}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Salvando...' : 'Salvar'}
                </Button>
              </div>
            </form>
          ) : (
            <dl className="space-y-3 text-[14px]">
              <div>
                <dt className="text-[var(--text-muted)]">E-mail</dt>
                <dd className="text-[var(--text-primary)] font-medium">{client.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Telefone</dt>
                <dd className="text-[var(--text-primary)] font-medium">{client.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Endereço</dt>
                <dd className="text-[var(--text-primary)] font-medium">
                  {[client.address, client.city && client.state ? `${client.city}/${client.state}` : client.city]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Observações</dt>
                <dd className="text-[var(--text-secondary)] whitespace-pre-wrap">
                  {client.notes || 'Sem observações registradas.'}
                </dd>
              </div>
            </dl>
          )}
        </Card>

        <div className="lg:col-span-7 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[var(--accent-primary-fg)]" aria-hidden="true" />
                <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                  Projetos vinculados ({linkedProjects.length})
                </h2>
              </div>
            </div>

            {linkedProjects.length === 0 ? (
              <p className="text-[14px] text-[var(--text-muted)] py-4">
                Nenhum projeto aberto para este cliente. Clique em “Abrir projeto” para agrupar imóveis, trabalhos e documentos.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {linkedProjects.map((project) => {
                  const scoped = buildProjectScopeSummary({
                    projectId: project.id,
                    properties,
                    jobs,
                    documents,
                    evidence,
                  });
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() =>
                        onNavigate(
                          buildDomainPath({
                            domain: 'operacao',
                            kind: 'operacao_project_detail',
                            projectId: project.id,
                            tab: 'visao_geral',
                          }),
                        )
                      }
                      className="w-full py-3.5 px-2 -mx-2 rounded-lg text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[15px] text-[var(--text-primary)] truncate">
                            {project.name}
                          </span>
                          <StatusBadge tone={PROJECT_STATUS_TONES[project.status]}>
                            {PROJECT_STATUS_LABELS[project.status]}
                          </StatusBadge>
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                          {scoped.properties.length} imóvel(is) · {scoped.jobs.length} trabalho(s) ·{' '}
                          {scoped.documents.length} doc(s)
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[var(--accent-primary-fg)] shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <Building2 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">Imóveis ({directProperties.length})</h3>
              </div>
              {directProperties.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">Nenhum imóvel vinculado diretamente.</p>
              ) : (
                <div className="space-y-1.5">
                  {directProperties.slice(0, 6).map((prop) => (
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
                      className="w-full text-left text-[13px] py-1.5 px-2 rounded-md hover:bg-[var(--bg-surface-hover)] text-[var(--accent-primary-fg)] truncate cursor-pointer"
                    >
                      {prop.title}
                    </button>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <ClipboardCheck className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">Trabalhos ({directJobs.length})</h3>
              </div>
              {directJobs.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">Nenhum trabalho técnico registrado.</p>
              ) : (
                <div className="space-y-1.5">
                  {directJobs.slice(0, 6).map((job) => (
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
                      className="w-full text-left text-[13px] py-1.5 px-2 rounded-md hover:bg-[var(--bg-surface-hover)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {job.title}
                      </span>
                      <StatusBadge tone={JOB_STATUS_TONES[job.status]} showIcon={false}>
                        {MODALITY_LABELS[job.modality].split(' ')[0]} · {STATUS_LABELS[job.status]}
                      </StatusBadge>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>

      {showNewProject && (
        <ModalShell
          title={`Abrir projeto para ${client.name}`}
          description="O cliente já ficará vinculado automaticamente ao novo projeto."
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
                form="new-project-client-form"
              >
                {saving ? 'Criando...' : 'Criar projeto'}
              </Button>
            </>
          }
        >
          <form id="new-project-client-form" onSubmit={handleCreateProject} className="space-y-4">
            <Field label="Nome do projeto" htmlFor="cprj-name" required>
              <Input
                id="cprj-name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex.: Laudo de avaliação — Unidade Jardins"
                required
              />
            </Field>
            <Field label="Descrição / escopo" htmlFor="cprj-desc">
              <Textarea
                id="cprj-desc"
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
              />
            </Field>
          </form>
        </ModalShell>
      )}

      {confirmDelete && (
        <ModalShell
          title="Confirmar remoção de cliente"
          description={`Deseja remover "${client.name}"? A operação realiza exclusão lógica auditada.`}
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
              <Button variant="danger" disabled={saving} onClick={handleDelete}>
                {saving ? 'Removendo...' : 'Confirmar remoção'}
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-[var(--text-secondary)]">
            Imóveis e trabalhos técnicos existentes permanecerão preservados no histórico da organização.
          </p>
        </ModalShell>
      )}
    </div>
  );
}
