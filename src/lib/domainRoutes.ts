import { normalizePathname } from './publicRoutes';

export type ProjectTab = 'visao_geral' | 'imoveis' | 'trabalhos' | 'documentos' | 'dossie';
export type PropertyTab =
  | 'visao_geral'
  | 'identificacao'
  | 'caracterizacao'
  | 'documentacao'
  | 'pesquisa'
  | 'dossie'
  | 'historico';
export type JobTab = 'resumo' | 'vistoria' | 'avaliacao' | 'laudo';
export type IntelligenceRouteSection = 'chat' | 'team' | 'activity' | 'approvals' | 'history';

export type DomainKey = 'operacao' | 'conhecimento' | 'inteligencia' | 'administracao' | 'academia';

export type DomainRoute =
  | { domain: 'operacao'; kind: 'operacao_overview' }
  | { domain: 'operacao'; kind: 'operacao_clients' }
  | { domain: 'operacao'; kind: 'operacao_client_new' }
  | { domain: 'operacao'; kind: 'operacao_client_detail'; clientId: string }
  | { domain: 'operacao'; kind: 'operacao_project_detail'; projectId: string; tab: ProjectTab }
  | { domain: 'operacao'; kind: 'operacao_property_detail'; propertyId: string; tab: PropertyTab }
  | { domain: 'operacao'; kind: 'operacao_job_detail'; jobId: string; tab: JobTab }
  | { domain: 'conhecimento'; kind: 'conhecimento_library' }
  | { domain: 'inteligencia'; kind: 'inteligencia_section'; section: IntelligenceRouteSection }
  | { domain: 'administracao'; kind: 'administracao_team' }
  | { domain: 'administracao'; kind: 'administracao_settings' }
  | { domain: 'academia'; kind: 'academia_courses' }
  | { domain: 'not_found'; kind: 'domain_not_found'; path: string };

const PROJECT_TABS: readonly ProjectTab[] = [
  'visao_geral',
  'imoveis',
  'trabalhos',
  'documentos',
  'dossie',
];

const PROPERTY_TABS: readonly PropertyTab[] = [
  'visao_geral',
  'identificacao',
  'caracterizacao',
  'documentacao',
  'pesquisa',
  'dossie',
  'historico',
];

const JOB_TABS: readonly JobTab[] = ['resumo', 'vistoria', 'avaliacao', 'laudo'];

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseDomainRoute(rawPathname: string, rawSearch = ''): DomainRoute {
  const path = normalizePathname(rawPathname);
  const params = new URLSearchParams(rawSearch);
  const rawTab = params.get('aba') ?? '';

  if (path === '/app' || path === '/app/' || path === '/operacao' || path === '/operacao/visao-geral') {
    return { domain: 'operacao', kind: 'operacao_overview' };
  }

  if (path === '/operacao/clientes') {
    return { domain: 'operacao', kind: 'operacao_clients' };
  }
  if (path === '/operacao/clientes/novo') {
    return { domain: 'operacao', kind: 'operacao_client_new' };
  }
  if (path.startsWith('/operacao/clientes/')) {
    const clientId = safeDecode(path.slice('/operacao/clientes/'.length));
    if (clientId && !clientId.includes('/')) {
      return { domain: 'operacao', kind: 'operacao_client_detail', clientId };
    }
  }
  if (path.startsWith('/operacao/projetos/')) {
    const projectId = safeDecode(path.slice('/operacao/projetos/'.length));
    if (projectId && !projectId.includes('/')) {
      const tab = (PROJECT_TABS as readonly string[]).includes(rawTab)
        ? (rawTab as ProjectTab)
        : 'visao_geral';
      return { domain: 'operacao', kind: 'operacao_project_detail', projectId, tab };
    }
  }
  if (path.startsWith('/operacao/imoveis/')) {
    const propertyId = safeDecode(path.slice('/operacao/imoveis/'.length));
    if (propertyId && !propertyId.includes('/')) {
      const tab = (PROPERTY_TABS as readonly string[]).includes(rawTab)
        ? (rawTab as PropertyTab)
        : 'visao_geral';
      return { domain: 'operacao', kind: 'operacao_property_detail', propertyId, tab };
    }
  }
  if (path.startsWith('/operacao/trabalhos/')) {
    const jobId = safeDecode(path.slice('/operacao/trabalhos/'.length));
    if (jobId && !jobId.includes('/')) {
      const tab = (JOB_TABS as readonly string[]).includes(rawTab)
        ? (rawTab as JobTab)
        : 'resumo';
      return { domain: 'operacao', kind: 'operacao_job_detail', jobId, tab };
    }
  }

  if (path === '/conhecimento' || path === '/conhecimento/biblioteca') {
    return { domain: 'conhecimento', kind: 'conhecimento_library' };
  }

  if (path === '/inteligencia' || path === '/inteligencia/conversas') {
    return { domain: 'inteligencia', kind: 'inteligencia_section', section: 'chat' };
  }
  if (path === '/inteligencia/agentes') {
    return { domain: 'inteligencia', kind: 'inteligencia_section', section: 'team' };
  }
  if (path === '/inteligencia/atividades') {
    return { domain: 'inteligencia', kind: 'inteligencia_section', section: 'activity' };
  }
  if (path === '/inteligencia/aprovacoes') {
    return { domain: 'inteligencia', kind: 'inteligencia_section', section: 'approvals' };
  }
  if (path === '/inteligencia/historico') {
    return { domain: 'inteligencia', kind: 'inteligencia_section', section: 'history' };
  }

  if (path === '/administracao' || path === '/administracao/equipe') {
    return { domain: 'administracao', kind: 'administracao_team' };
  }
  if (path === '/administracao/configuracoes') {
    return { domain: 'administracao', kind: 'administracao_settings' };
  }

  if (path === '/academia' || path === '/academia/cursos') {
    return { domain: 'academia', kind: 'academia_courses' };
  }

  return { domain: 'not_found', kind: 'domain_not_found', path };
}

export function buildDomainPath(route: DomainRoute): string {
  switch (route.kind) {
    case 'operacao_overview':
      return '/operacao/visao-geral';
    case 'operacao_clients':
      return '/operacao/clientes';
    case 'operacao_client_new':
      return '/operacao/clientes/novo';
    case 'operacao_client_detail':
      return `/operacao/clientes/${encodeURIComponent(route.clientId)}`;
    case 'operacao_project_detail':
      return route.tab === 'visao_geral'
        ? `/operacao/projetos/${encodeURIComponent(route.projectId)}`
        : `/operacao/projetos/${encodeURIComponent(route.projectId)}?aba=${route.tab}`;
    case 'operacao_property_detail':
      return route.tab === 'visao_geral'
        ? `/operacao/imoveis/${encodeURIComponent(route.propertyId)}`
        : `/operacao/imoveis/${encodeURIComponent(route.propertyId)}?aba=${route.tab}`;
    case 'operacao_job_detail':
      return route.tab === 'resumo'
        ? `/operacao/trabalhos/${encodeURIComponent(route.jobId)}`
        : `/operacao/trabalhos/${encodeURIComponent(route.jobId)}?aba=${route.tab}`;
    case 'conhecimento_library':
      return '/conhecimento/biblioteca';
    case 'inteligencia_section': {
      const slugMap: Record<IntelligenceRouteSection, string> = {
        chat: 'conversas',
        team: 'agentes',
        activity: 'atividades',
        approvals: 'aprovacoes',
        history: 'historico',
      };
      return `/inteligencia/${slugMap[route.section]}`;
    }
    case 'administracao_team':
      return '/administracao/equipe';
    case 'administracao_settings':
      return '/administracao/configuracoes';
    case 'academia_courses':
      return '/academia/cursos';
    case 'domain_not_found':
      return route.path;
  }
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbContext {
  clientName?: string;
  clientId?: string;
  projectName?: string;
  projectId?: string;
  propertyTitle?: string;
  jobTitle?: string;
}

export function getRouteBreadcrumbs(
  route: DomainRoute,
  ctx: BreadcrumbContext = {},
): BreadcrumbItem[] {
  switch (route.kind) {
    case 'operacao_overview':
      return [{ label: 'Operação' }, { label: 'Visão geral' }];
    case 'operacao_clients':
      return [
        { label: 'Operação', href: '/operacao/visao-geral' },
        { label: 'Clientes' },
      ];
    case 'operacao_client_new':
      return [
        { label: 'Operação', href: '/operacao/visao-geral' },
        { label: 'Clientes', href: '/operacao/clientes' },
        { label: 'Novo cliente' },
      ];
    case 'operacao_client_detail':
      return [
        { label: 'Operação', href: '/operacao/visao-geral' },
        { label: 'Clientes', href: '/operacao/clientes' },
        { label: ctx.clientName || 'Cliente' },
      ];
    case 'operacao_project_detail': {
      const items: BreadcrumbItem[] = [
        { label: 'Operação', href: '/operacao/visao-geral' },
        { label: 'Clientes', href: '/operacao/clientes' },
      ];
      if (ctx.clientId && ctx.clientName) {
        items.push({
          label: ctx.clientName,
          href: buildDomainPath({
            domain: 'operacao',
            kind: 'operacao_client_detail',
            clientId: ctx.clientId,
          }),
        });
      }
      items.push({ label: ctx.projectName || 'Projeto' });
      return items;
    }
    case 'operacao_property_detail': {
      const items: BreadcrumbItem[] = [
        { label: 'Operação', href: '/operacao/visao-geral' },
      ];
      if (ctx.projectId && ctx.projectName) {
        items.push({
          label: ctx.projectName,
          href: buildDomainPath({
            domain: 'operacao',
            kind: 'operacao_project_detail',
            projectId: ctx.projectId,
            tab: 'imoveis',
          }),
        });
      } else {
        items.push({ label: 'Clientes', href: '/operacao/clientes' });
      }
      items.push({ label: ctx.propertyTitle || 'Imóvel' });
      return items;
    }
    case 'operacao_job_detail': {
      const items: BreadcrumbItem[] = [
        { label: 'Operação', href: '/operacao/visao-geral' },
      ];
      if (ctx.projectId && ctx.projectName) {
        items.push({
          label: ctx.projectName,
          href: buildDomainPath({
            domain: 'operacao',
            kind: 'operacao_project_detail',
            projectId: ctx.projectId,
            tab: 'trabalhos',
          }),
        });
      } else {
        items.push({ label: 'Clientes', href: '/operacao/clientes' });
      }
      items.push({ label: ctx.jobTitle || 'Trabalho técnico' });
      return items;
    }
    case 'conhecimento_library':
      return [{ label: 'Conhecimento' }, { label: 'Biblioteca' }];
    case 'inteligencia_section': {
      const sectionLabels: Record<IntelligenceRouteSection, string> = {
        chat: 'Conversas',
        team: 'Agentes especializados',
        activity: 'Atividades',
        approvals: 'Aprovações',
        history: 'Histórico',
      };
      return [
        { label: 'Inteligência', href: '/inteligencia/conversas' },
        { label: sectionLabels[route.section] },
      ];
    }
    case 'administracao_team':
      return [{ label: 'Administração' }, { label: 'Equipe e acessos' }];
    case 'administracao_settings':
      return [{ label: 'Administração' }, { label: 'Configurações' }];
    case 'academia_courses':
      return [{ label: 'Academia' }, { label: 'Cursos e tutoriais' }];
    case 'domain_not_found':
      return [{ label: 'Página não encontrada' }];
  }
}

export function buildDomainPathWithQuery(
  pathname: string,
  updates: Record<string, string | null | undefined>,
): string {
  const currentSearch =
    typeof window !== 'undefined' ? window.location.search : '';
  const params = new URLSearchParams(currentSearch);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === '') {
      params.delete(key);
    } else {
      params.set(key, value);
    }
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
