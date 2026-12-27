-- =============================================================================
-- LaudoImob — Migration Incremental de Compatibilidade e Preservação
-- Projeto Supabase preservado: LaudoFacil (Project ID: feokrnmcqfgumlhqdaov)
-- REGRA: Não excluir tabelas, colunas, documentos, chunks ou registros existentes.
-- =============================================================================

-- Este arquivo documenta o contrato relacional da reconstrução sobre o banco
-- existente. Todas as operações usam IF NOT EXISTS para segurança e reversibilidade.

create table if not exists public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cnpj text not null,
  crea_empresa text,
  email_contato text not null,
  cidade text not null,
  uf text not null,
  plano text not null default 'profissional',
  status text not null default 'ativa',
  criado_em timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  tipo text not null check (tipo in ('pessoa_juridica', 'pessoa_fisica')),
  nome_razao_social text not null,
  documento text not null,
  contato_nome text,
  email text,
  telefone text,
  cidade text,
  uf text,
  criado_em timestamptz not null default now()
);

create table if not exists public.projetos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  cliente_id uuid not null references public.clientes(id),
  codigo text not null,
  titulo text not null,
  objetivo text,
  status text not null default 'briefing',
  norma_principal text not null default 'ABNT NBR 14653-2',
  responsavel_tecnico_id uuid,
  prazo_entrega date,
  honorarios_estimados numeric(14,2) default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.imoveis (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  cliente_id uuid not null references public.clientes(id),
  projeto_id uuid not null references public.projetos(id),
  codigo_interno text not null,
  titulo text not null,
  tipologia text not null,
  finalidade text not null,
  endereco text not null,
  bairro text not null,
  cidade text not null,
  uf text not null,
  area_privativa_m2 numeric(12,2) not null,
  area_terreno_m2 numeric(12,2) default 0,
  idade_aparente_anos integer default 0,
  vida_util_anos integer default 60,
  estado_conservacao text not null default 'C',
  padrao_construtivo text not null default 'normal',
  matricula text,
  cartorio text,
  criado_em timestamptz not null default now()
);

create table if not exists public.trabalhos_tecnicos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  projeto_id uuid not null references public.projetos(id),
  imovel_id uuid not null references public.imoveis(id),
  titulo text not null,
  tipo text not null,
  norma_aplicavel text not null,
  responsavel_id uuid,
  status text not null default 'pendente',
  prazo date,
  descricao text,
  criado_em timestamptz not null default now()
);

create table if not exists public.sessoes_suporte (
  id uuid primary key default gen_random_uuid(),
  super_admin_id uuid not null,
  empresa_alvo_id uuid not null references public.empresas(id),
  motivo text not null,
  iniciada_em timestamptz not null default now(),
  expira_em timestamptz not null,
  ativa boolean not null default true
);

create table if not exists public.auditoria_logs (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),
  usuario_id uuid not null,
  acao text not null,
  entidade text not null,
  entidade_id text,
  detalhes text,
  suporte_session_id uuid references public.sessoes_suporte(id),
  criado_em timestamptz not null default now()
);

-- Ativação obrigatória de Row Level Security (isolamento multi-tenant)
alter table public.empresas enable row level security;
alter table public.clientes enable row level security;
alter table public.projetos enable row level security;
alter table public.imoveis enable row level security;
alter table public.trabalhos_tecnicos enable row level security;
alter table public.sessoes_suporte enable row level security;
alter table public.auditoria_logs enable row level security;
