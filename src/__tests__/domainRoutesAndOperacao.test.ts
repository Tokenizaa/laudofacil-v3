import { describe, expect, it } from 'vitest';
import {
  buildDomainPath,
  getRouteBreadcrumbs,
  parseDomainRoute,
} from '../lib/domainRoutes';
import { parseAppRoute } from '../lib/publicRoutes';
import {
  buildProjectScopeSummary,
  computePropertyDossierProgress,
  filterAndPaginateClients,
  getClientsForProject,
  getProjectsForClient,
  type ProjectClientLink,
} from '../domains/operacao/operacaoModel';
import type {
  BusinessProject,
  Client,
  Property,
  PropertyDocument,
  PropertyEvidence,
  TechnicalJob,
} from '../types/domain';

const sampleClients: Client[] = [
  {
    id: 'cli-1',
    organizationId: 'org-1',
    type: 'PF',
    name: 'Ana Paula Ferreira',
    document: '123.456.789-00',
    email: 'ana@exemplo.com',
    city: 'São Paulo',
    state: 'SP',
    createdBy: 'uid-1',
  },
  {
    id: 'cli-2',
    organizationId: 'org-1',
    type: 'PJ',
    name: 'Construtora Horizonte Ltda',
    document: '12.345.678/0001-99',
    email: 'engenharia@horizonte.com.br',
    city: 'Campinas',
    state: 'SP',
    createdBy: 'uid-1',
  },
  {
    id: 'cli-3',
    organizationId: 'org-1',
    type: 'PF',
    name: 'Carlos Eduardo Mendes',
    document: '987.654.321-11',
    city: 'Curitiba',
    state: 'PR',
    createdBy: 'uid-1',
  },
];

const sampleProjects: BusinessProject[] = [
  {
    id: 'prj-1',
    organizationId: 'org-1',
    name: 'Avaliação Cartório Paulista',
    code: 'PRJ-001',
    status: 'active',
    createdBy: 'uid-1',
  },
  {
    id: 'prj-2',
    organizationId: 'org-1',
    name: 'Vistoria Galpão Campinas',
    code: 'PRJ-002',
    status: 'planning',
    createdBy: 'uid-1',
  },
];

const sampleLinks: ProjectClientLink[] = [
  { organizationId: 'org-1', projectId: 'prj-1', clientId: 'cli-1', relationship: 'contratante' },
  { organizationId: 'org-1', projectId: 'prj-2', clientId: 'cli-2', relationship: 'contratante' },
  { organizationId: 'org-1', projectId: 'prj-1', clientId: 'cli-2', relationship: 'coparticipante' },
];

const sampleProperties: Property[] = [
  {
    id: 'prop-1',
    projectId: 'prj-1',
    clientId: 'cli-1',
    title: 'Apartamento Jardins 140m²',
    category: 'urbano',
    propertyType: 'Apartamento',
    address: 'Rua Oscar Freire, 100',
    city: 'São Paulo',
    state: 'SP',
    matricula: '45.120',
    privateArea: 140,
    marketResearchStatus: 'concluida',
    marketResearchCount: 6,
    createdBy: 'uid-1',
  },
  {
    id: 'prop-2',
    clientId: 'cli-3',
    title: 'Terreno Legado Sem Projeto',
    category: 'urbano',
    propertyType: 'Terreno',
    city: 'Curitiba',
    state: 'PR',
    createdBy: 'uid-1',
  },
];

const sampleJobs: TechnicalJob[] = [
  {
    id: 'job-1',
    projectId: 'prj-1',
    clientId: 'cli-1',
    propertyId: 'prop-1',
    title: 'Avaliação Urbana Jardins',
    modality: 'avaliacao_urbana',
    status: 'emitido',
    createdBy: 'uid-1',
  },
  {
    id: 'job-2',
    propertyId: 'prop-1',
    title: 'Vistoria Cautelar Jardins',
    modality: 'vistoria_constatacao',
    status: 'campo',
    createdBy: 'uid-1',
  },
  {
    id: 'job-3',
    propertyId: 'prop-2',
    title: 'Avaliação Terreno Legado',
    modality: 'avaliacao_urbana',
    status: 'planejamento',
    createdBy: 'uid-1',
  },
];

const sampleDocs: PropertyDocument[] = [
  {
    id: 'doc-1',
    propertyId: 'prop-1',
    projectId: 'prj-1',
    name: 'Matrícula atualizada',
    category: 'matricula_registro',
    conferenceStatus: 'conferido',
    includedDate: '2026-12-01',
    storageBackend: 'supabase_storage',
    createdBy: 'uid-1',
  },
  {
    id: 'doc-2',
    propertyId: 'prop-1',
    jobId: 'job-2',
    name: 'IPTU 2026',
    category: 'documento_municipal',
    conferenceStatus: 'pendente',
    includedDate: '2026-12-02',
    storageBackend: 'metadata_only',
    createdBy: 'uid-1',
  },
];

const sampleEvidence: PropertyEvidence[] = [
  {
    id: 'ev-1',
    propertyId: 'prop-1',
    jobId: 'job-1',
    title: 'Fachada frontal',
    kind: 'fotografia',
    statementNature: 'observacao_direta',
    recordedDate: '2026-12-03',
    storageBackend: 'supabase_storage',
    createdBy: 'uid-1',
  },
];

describe('domainRoutes & publicRoutes', () => {
  it('recognizes all domain prefixes as authenticated app routes', () => {
    expect(parseAppRoute('/operacao/visao-geral')).toEqual({ kind: 'app', path: '/operacao/visao-geral' });
    expect(parseAppRoute('/operacao/clientes/cli-1')).toEqual({ kind: 'app', path: '/operacao/clientes/cli-1' });
    expect(parseAppRoute('/operacao/projetos/prj-1')).toEqual({ kind: 'app', path: '/operacao/projetos/prj-1' });
    expect(parseAppRoute('/conhecimento/biblioteca')).toEqual({ kind: 'app', path: '/conhecimento/biblioteca' });
    expect(parseAppRoute('/inteligencia/agentes')).toEqual({ kind: 'app', path: '/inteligencia/agentes' });
    expect(parseAppRoute('/administracao/equipe')).toEqual({ kind: 'app', path: '/administracao/equipe' });
    expect(parseAppRoute('/academia/cursos')).toEqual({ kind: 'app', path: '/academia/cursos' });
  });

  it('round-trips every domain route and query tab cleanly', () => {
    const routes = [
      { domain: 'operacao', kind: 'operacao_overview' } as const,
      { domain: 'operacao', kind: 'operacao_clients' } as const,
      { domain: 'operacao', kind: 'operacao_client_new' } as const,
      { domain: 'operacao', kind: 'operacao_client_detail', clientId: 'cli-1' } as const,
      { domain: 'operacao', kind: 'operacao_project_detail', projectId: 'prj-1', tab: 'documentos' } as const,
      { domain: 'operacao', kind: 'operacao_property_detail', propertyId: 'prop-1', tab: 'pesquisa' } as const,
      { domain: 'operacao', kind: 'operacao_job_detail', jobId: 'job-1', tab: 'avaliacao' } as const,
      { domain: 'conhecimento', kind: 'conhecimento_library' } as const,
      { domain: 'inteligencia', kind: 'inteligencia_section', section: 'approvals' } as const,
      { domain: 'administracao', kind: 'administracao_team' } as const,
      { domain: 'administracao', kind: 'administracao_settings' } as const,
      { domain: 'academia', kind: 'academia_courses' } as const,
    ];

    for (const r of routes) {
      const built = buildDomainPath(r);
      const [pathname, search] = built.split('?');
      expect(parseDomainRoute(pathname, search ? `?${search}` : '')).toEqual(r);
    }
  });

  it('falls back invalid tabs to default tabs', () => {
    expect(parseDomainRoute('/operacao/projetos/prj-1', '?aba=invalida')).toEqual({
      domain: 'operacao',
      kind: 'operacao_project_detail',
      projectId: 'prj-1',
      tab: 'visao_geral',
    });
    expect(parseDomainRoute('/operacao/imoveis/prop-1', '?aba=nope')).toEqual({
      domain: 'operacao',
      kind: 'operacao_property_detail',
      propertyId: 'prop-1',
      tab: 'visao_geral',
    });
    expect(parseDomainRoute('/operacao/trabalhos/job-1', '?aba=nope')).toEqual({
      domain: 'operacao',
      kind: 'operacao_job_detail',
      jobId: 'job-1',
      tab: 'resumo',
    });
  });

  it('returns an explicit not-found route for unknown domain paths', () => {
    expect(parseDomainRoute('/operacao/nao-existe')).toEqual({
      domain: 'not_found',
      kind: 'domain_not_found',
      path: '/operacao/nao-existe',
    });
  });

  it('builds hierarchical breadcrumbs for project, property, and job', () => {
    const projCrumbs = getRouteBreadcrumbs(
      { domain: 'operacao', kind: 'operacao_project_detail', projectId: 'prj-1', tab: 'imoveis' },
      { clientId: 'cli-1', clientName: 'Ana Paula', projectId: 'prj-1', projectName: 'Cartório Paulista' },
    );
    expect(projCrumbs.map((c) => c.label)).toEqual([
      'Operação',
      'Clientes',
      'Ana Paula',
      'Cartório Paulista',
    ]);
    expect(projCrumbs[2].href).toBe('/operacao/clientes/cli-1');

    const jobCrumbs = getRouteBreadcrumbs(
      { domain: 'operacao', kind: 'operacao_job_detail', jobId: 'job-1', tab: 'laudo' },
      { projectId: 'prj-1', projectName: 'Cartório Paulista', jobTitle: 'Avaliação Jardins' },
    );
    expect(jobCrumbs.map((c) => c.label)).toEqual([
      'Operação',
      'Cartório Paulista',
      'Avaliação Jardins',
    ]);
    expect(jobCrumbs[1].href).toBe('/operacao/projetos/prj-1?aba=trabalhos');
  });
});

describe('operacaoModel', () => {
  it('filters and paginates clients deterministically', () => {
    const byQuery = filterAndPaginateClients(sampleClients, {
      query: 'horizonte',
      type: 'todos',
      page: 1,
      pageSize: 10,
    });
    expect(byQuery.total).toBe(1);
    expect(byQuery.items[0].id).toBe('cli-2');

    const onlyPf = filterAndPaginateClients(sampleClients, {
      query: '',
      type: 'PF',
      page: 1,
      pageSize: 1,
    });
    expect(onlyPf.total).toBe(2);
    expect(onlyPf.totalPages).toBe(2);
    expect(onlyPf.items).toHaveLength(1);

    const outOfRange = filterAndPaginateClients(sampleClients, {
      query: '',
      type: 'PF',
      page: 99,
      pageSize: 1,
    });
    expect(outOfRange.page).toBe(2);
  });

  it('resolves many-to-many client-project relationships', () => {
    const cli2Projects = getProjectsForClient('cli-2', sampleProjects, sampleLinks);
    expect(cli2Projects.map((p) => p.id)).toEqual(['prj-1', 'prj-2']);

    const prj1Clients = getClientsForProject('prj-1', sampleClients, sampleLinks);
    expect(prj1Clients.map((c) => ({ id: c.id, relationship: c.relationship }))).toEqual([
      { id: 'cli-1', relationship: 'contratante' },
      { id: 'cli-2', relationship: 'coparticipante' },
    ]);
  });

  it('aggregates project scope including records linked via property or job', () => {
    const summary = buildProjectScopeSummary({
      projectId: 'prj-1',
      properties: sampleProperties,
      jobs: sampleJobs,
      documents: sampleDocs,
      evidence: sampleEvidence,
    });

    expect(summary.properties.map((p) => p.id)).toEqual(['prop-1']);
    expect(summary.jobs.map((j) => j.id)).toEqual(['job-1', 'job-2']);
    expect(summary.documents.map((d) => d.id)).toEqual(['doc-1', 'doc-2']);
    expect(summary.evidence.map((e) => e.id)).toEqual(['ev-1']);
    expect(summary.pendingDocs).toBe(1);
    expect(summary.emittedJobs).toBe(1);
    expect(summary.openJobs).toBe(1);
  });

  it('computes property dossier completeness percentage', () => {
    const complete = computePropertyDossierProgress({
      property: sampleProperties[0],
      jobs: [sampleJobs[0]],
      documents: [sampleDocs[0]],
      evidence: [sampleEvidence[0]],
    });
    expect(complete.percent).toBe(100);
    expect(complete.items.every((i) => i.done)).toBe(true);

    const bare = computePropertyDossierProgress({
      property: sampleProperties[1],
      jobs: [],
      documents: [],
      evidence: [],
    });
    expect(bare.percent).toBe(0);
    expect(bare.items.every((i) => !i.done)).toBe(true);
  });
});
