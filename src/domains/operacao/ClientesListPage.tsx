import { ArrowRight, ChevronLeft, ChevronRight, Plus, Search, Users } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { buildDomainPath, buildDomainPathWithQuery } from '../../lib/domainRoutes';
import type { BusinessProject, Client, Property, TechnicalJob } from '../../types/domain';
import {
  filterAndPaginateClients,
  getProjectsForClient,
  type ProjectClientLink,
} from './operacaoModel';

interface ClientesListPageProps {
  clients: Client[];
  projects: BusinessProject[];
  projectLinks: ProjectClientLink[];
  properties: Property[];
  jobs: TechnicalJob[];
  canWrite: boolean;
  onNavigate: (path: string) => void;
}

export function ClientesListPage({
  clients,
  projects,
  projectLinks,
  properties,
  jobs,
  canWrite,
  onNavigate,
}: ClientesListPageProps) {
  const params =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const query = params.get('busca') ?? '';
  const rawType = params.get('tipo');
  const type: 'todos' | 'PF' | 'PJ' = rawType === 'PF' || rawType === 'PJ' ? rawType : 'todos';
  const rawPage = Number(params.get('pagina') ?? '1');
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

  const result = filterAndPaginateClients(clients, { query, type, page, pageSize: 12 });

  const updateFilter = (updates: Record<string, string | null>) => {
    onNavigate(buildDomainPathWithQuery('/operacao/clientes', updates));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Gerencie contratantes Pessoa Física e Jurídica e acesse os projetos vinculados a cada cliente."
        actions={
          canWrite ? (
            <Button
              variant="primary"
              onClick={() =>
                onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_client_new' }))
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo cliente
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            aria-label="Buscar clientes"
            value={query}
            onChange={(e) => updateFilter({ busca: e.target.value || null, pagina: null })}
            placeholder="Buscar por nome, CPF/CNPJ, e-mail ou cidade..."
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filtrar por tipo de pessoa"
          value={type}
          onChange={(e) =>
            updateFilter({
              tipo: e.target.value === 'todos' ? null : e.target.value,
              pagina: null,
            })
          }
          className="sm:w-44"
        >
          <option value="todos">Todos os tipos</option>
          <option value="PF">Pessoa Física (PF)</option>
          <option value="PJ">Pessoa Jurídica (PJ)</option>
        </Select>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title={
            clients.length === 0
              ? 'Nenhum cliente cadastrado ainda'
              : 'Nenhum cliente corresponde aos filtros'
          }
          description={
            clients.length === 0
              ? 'Cadastre seu primeiro cliente para abrir projetos e vincular imóveis, trabalhos técnicos e documentos.'
              : 'Ajuste o termo de busca ou limpe o filtro de tipo de pessoa.'
          }
          action={
            clients.length === 0 && canWrite ? (
              <Button
                variant="primary"
                onClick={() =>
                  onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_client_new' }))
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Cadastrar cliente
              </Button>
            ) : query || type !== 'todos' ? (
              <Button variant="secondary" onClick={() => onNavigate('/operacao/clientes')}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]">
            {result.items.map((client) => {
              const clientProjects = getProjectsForClient(client.id, projects, projectLinks);
              const clientProps = properties.filter((p) => p.clientId === client.id).length;
              const clientJobs = jobs.filter((j) => j.clientId === client.id).length;
              const href = buildDomainPath({
                domain: 'operacao',
                kind: 'operacao_client_detail',
                clientId: client.id,
              });
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => onNavigate(href)}
                  className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-semibold text-[var(--text-primary)] truncate">
                        {client.name}
                      </span>
                      <StatusBadge tone="neutral" showIcon={false}>
                        {client.type}
                      </StatusBadge>
                      {client.isDemo && (
                        <StatusBadge tone="warning" showIcon={false}>
                          DEMO
                        </StatusBadge>
                      )}
                    </div>
                    <p className="text-[13px] text-[var(--text-muted)] truncate">
                      {[client.document, client.email, client.city && client.state ? `${client.city}/${client.state}` : client.city]
                        .filter(Boolean)
                        .join(' · ') || 'Sem dados de contato adicionais'}
                    </p>
                    <p className="text-[13px] text-[var(--text-secondary)]">
                      {clientProjects.length} projeto(s) · {clientProps} imóvel(is) · {clientJobs}{' '}
                      trabalho(s)
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--accent-primary-fg)] shrink-0">
                    Abrir cliente <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>

          {result.totalPages > 1 && (
            <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[13px] text-[var(--text-muted)]">
              <span>
                Página {result.page} de {result.totalPages} ({result.total} cliente(s))
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={result.page <= 1}
                  onClick={() =>
                    updateFilter({ pagina: result.page - 1 <= 1 ? null : String(result.page - 1) })
                  }
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Anterior
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={result.page >= result.totalPages}
                  onClick={() => updateFilter({ pagina: String(result.page + 1) })}
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
