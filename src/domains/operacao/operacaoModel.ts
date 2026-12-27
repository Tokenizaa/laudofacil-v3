import type { StatusTone } from '../../components/ui/DesignSystem';
import type {
  BusinessProject,
  Client,
  JobStatus,
  Property,
  PropertyDocument,
  PropertyEvidence,
  TechnicalJob,
} from '../../types/domain';

export interface ProjectClientLink {
  organizationId: string;
  projectId: string;
  clientId: string;
  relationship: string;
}

export const PROJECT_STATUS_LABELS: Record<BusinessProject['status'], string> = {
  planning: 'Em planejamento',
  active: 'Em andamento',
  on_hold: 'Em pausa',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  archived: 'Arquivado',
};

export const PROJECT_STATUS_TONES: Record<BusinessProject['status'], StatusTone> = {
  planning: 'neutral',
  active: 'info',
  on_hold: 'warning',
  completed: 'success',
  cancelled: 'error',
  archived: 'neutral',
};

export const JOB_STATUS_TONES: Record<JobStatus, StatusTone> = {
  planejamento: 'neutral',
  campo: 'info',
  analise: 'info',
  revisao: 'warning',
  aprovado: 'success',
  emitido: 'success',
  retificado: 'warning',
};

export interface ClientFilterOptions {
  query: string;
  type: 'todos' | 'PF' | 'PJ';
  page: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
}

export function filterAndPaginateClients(
  clients: ReadonlyArray<Client>,
  opts: ClientFilterOptions,
): PaginatedResult<Client> {
  const pageSize = opts.pageSize ?? 12;
  const q = opts.query.trim().toLowerCase();

  const filtered = clients.filter((c) => {
    if (opts.type !== 'todos' && c.type !== opts.type) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.document ?? '').toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q) ||
      (c.city ?? '').toLowerCase().includes(q)
    );
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, Math.min(opts.page, totalPages));
  const start = (safePage - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page: safePage,
    totalPages,
    pageSize,
  };
}

export function getProjectsForClient(
  clientId: string,
  projects: ReadonlyArray<BusinessProject>,
  links: ReadonlyArray<ProjectClientLink>,
): BusinessProject[] {
  const ids = new Set(
    links.filter((l) => l.clientId === clientId).map((l) => l.projectId),
  );
  return projects.filter((p) => ids.has(p.id));
}

export function getClientsForProject(
  projectId: string,
  clients: ReadonlyArray<Client>,
  links: ReadonlyArray<ProjectClientLink>,
): Array<Client & { relationship: string }> {
  const relByClient = new Map<string, string>();
  for (const l of links) {
    if (l.projectId === projectId) {
      relByClient.set(l.clientId, l.relationship || 'cliente');
    }
  }
  return clients
    .filter((c) => relByClient.has(c.id))
    .map((c) => ({ ...c, relationship: relByClient.get(c.id) ?? 'cliente' }));
}

export interface ProjectScopeSummary {
  properties: Property[];
  jobs: TechnicalJob[];
  documents: PropertyDocument[];
  evidence: PropertyEvidence[];
  pendingDocs: number;
  emittedJobs: number;
  openJobs: number;
}

export function buildProjectScopeSummary(input: {
  projectId: string;
  properties: ReadonlyArray<Property>;
  jobs: ReadonlyArray<TechnicalJob>;
  documents: ReadonlyArray<PropertyDocument>;
  evidence: ReadonlyArray<PropertyEvidence>;
}): ProjectScopeSummary {
  const properties = input.properties.filter((p) => p.projectId === input.projectId);
  const propertyIds = new Set(properties.map((p) => p.id));

  const jobs = input.jobs.filter(
    (j) => j.projectId === input.projectId || (j.propertyId && propertyIds.has(j.propertyId)),
  );
  const jobIds = new Set(jobs.map((j) => j.id));

  const documents = input.documents.filter(
    (d) =>
      d.projectId === input.projectId ||
      propertyIds.has(d.propertyId) ||
      (d.jobId && jobIds.has(d.jobId)),
  );
  const evidence = input.evidence.filter(
    (e) =>
      e.projectId === input.projectId ||
      propertyIds.has(e.propertyId) ||
      (e.jobId && jobIds.has(e.jobId)),
  );

  const pendingDocs = documents.filter(
    (d) => d.conferenceStatus === 'pendente' || d.conferenceStatus === 'inconsistente',
  ).length;
  const emittedJobs = jobs.filter(
    (j) => j.status === 'emitido' || j.status === 'retificado' || j.status === 'aprovado',
  ).length;

  return {
    properties,
    jobs,
    documents,
    evidence,
    pendingDocs,
    emittedJobs,
    openJobs: jobs.length - emittedJobs,
  };
}

export interface DossierChecklistEntry {
  key: string;
  label: string;
  done: boolean;
  detail: string;
}

export function computePropertyDossierProgress(input: {
  property: Property;
  jobs: ReadonlyArray<TechnicalJob>;
  documents: ReadonlyArray<PropertyDocument>;
  evidence: ReadonlyArray<PropertyEvidence>;
}): { percent: number; items: DossierChecklistEntry[] } {
  const prop = input.property;
  const hasId = Boolean(prop.title && prop.city && prop.state && (prop.matricula || prop.address));
  const hasCharacterization = Boolean(
    prop.landArea || prop.builtArea || prop.privateArea || prop.ruralAreaHa || prop.constructiveStandard,
  );
  const hasDocs = input.documents.length > 0;
  const hasEvidence = input.evidence.length > 0;
  const hasResearch =
    prop.marketResearchStatus === 'concluida' ||
    prop.marketResearchStatus === 'parcial' ||
    (prop.marketResearchCount ?? 0) > 0;
  const hasJobs = input.jobs.length > 0;
  const hasEmitted = input.jobs.some((j) => j.status === 'emitido' || j.status === 'retificado');

  const items: DossierChecklistEntry[] = [
    {
      key: 'identificacao',
      label: 'Identificação e localização',
      done: hasId,
      detail: hasId ? 'Dados essenciais preenchidos' : 'Informe endereço ou matrícula',
    },
    {
      key: 'caracterizacao',
      label: 'Caracterização construtiva e áreas',
      done: hasCharacterization,
      detail: hasCharacterization ? 'Áreas ou padrão informados' : 'Preencha áreas e características',
    },
    {
      key: 'documentacao',
      label: 'Documentação anexada',
      done: hasDocs,
      detail: `${input.documents.length} documento(s) registrado(s)`,
    },
    {
      key: 'evidencias',
      label: 'Evidências de campo',
      done: hasEvidence,
      detail: `${input.evidence.length} evidência(s) preservada(s)`,
    },
    {
      key: 'pesquisa',
      label: 'Pesquisa de mercado',
      done: hasResearch,
      detail: hasResearch ? `${prop.marketResearchCount ?? 0} referência(s)` : 'Aguardando pesquisa',
    },
    {
      key: 'trabalhos',
      label: 'Trabalho técnico vinculado',
      done: hasJobs,
      detail: `${input.jobs.length} trabalho(s) técnico(s)`,
    },
    {
      key: 'emissao',
      label: 'Laudo / parecer emitido',
      done: hasEmitted,
      detail: hasEmitted ? 'Há entrega emitida' : 'Aguardando emissão',
    },
  ];

  const completed = items.filter((i) => i.done).length;
  return {
    percent: Math.round((completed / items.length) * 100),
    items,
  };
}
