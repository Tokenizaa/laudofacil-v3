export type UserRole =
  | 'super_admin'
  | 'empresa_admin'
  | 'engenheiro_avaliador'
  | 'perito'
  | 'analista_mercado'
  | 'visualizador';

export type ProjectStatus =
  | 'briefing'
  | 'pesquisa_mercado'
  | 'vistoria'
  | 'calculo_modelagem'
  | 'revisao_tecnica'
  | 'concluido';

export type WorkType =
  | 'avaliacao_nbr14653_2'
  | 'avaliacao_nbr14653_3'
  | 'pericia_engenharia'
  | 'parecer_tecnico'
  | 'pesquisa_mercado'
  | 'vistoria_cautelar';

export type PropertyType =
  | 'apartamento'
  | 'casa'
  | 'escritorio_corporativo'
  | 'galpao_logistico'
  | 'terreno_urbano'
  | 'imovel_rural';

export type AgentDepartmentId =
  | 'direcao_coordenacao'
  | 'pesquisa_mercado'
  | 'engenharia_avaliacoes'
  | 'documentacao_evidencias'
  | 'normas_conformidade'
  | 'vistorias_pericias'
  | 'laudos_producao'
  | 'auditoria_qualidade';

export type DataOrigin = 'demo_ficticio' | 'producao_supabase' | 'usuario_local';

export interface Empresa {
  id: string;
  nome: string;
  cnpj: string;
  crea_empresa?: string;
  email_contato: string;
  telefone?: string;
  cidade: string;
  uf: string;
  plano: 'essencial' | 'profissional' | 'enterprise';
  status: 'ativa' | 'suspensa' | 'trial';
  limite_usuarios: number;
  limite_projetos_mes: number;
  criado_em: string;
  origem: DataOrigin;
}

export interface Usuario {
  id: string;
  empresa_id: string;
  nome: string;
  email: string;
  cargo: string;
  registro_profissional?: string; // Ex: CREA-SP 5069123456
  role: UserRole;
  ativo: boolean;
  ultimo_acesso?: string;
  origem: DataOrigin;
}

export interface Convite {
  id: string;
  empresa_id: string;
  email: string;
  role: UserRole;
  status: 'pendente' | 'aceito' | 'expirado';
  criado_por: string;
  criado_em: string;
  expira_em: string;
}

export interface Cliente {
  id: string;
  empresa_id: string;
  tipo: 'pessoa_juridica' | 'pessoa_fisica';
  nome_razao_social: string;
  documento: string; // CPF ou CNPJ
  contato_nome: string;
  email: string;
  telefone: string;
  cidade: string;
  uf: string;
  criado_em: string;
  origem: DataOrigin;
}

export interface Imovel {
  id: string;
  empresa_id: string;
  cliente_id: string;
  projeto_id: string;
  codigo_interno: string;
  titulo: string;
  tipologia: PropertyType;
  finalidade: 'garantia_bancaria' | 'judicial' | 'compra_venda' | 'contabil_ifrs' | 'seguro' | 'locacao';
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
  area_privativa_m2: number;
  area_terreno_m2: number;
  idade_aparente_anos: number;
  vida_util_anos: number;
  estado_conservacao: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
  padrao_construtivo: 'baixo' | 'normal' | 'alto' | 'luxo';
  matricula?: string;
  cartorio?: string;
  imagem_url?: string;
  origem: DataOrigin;
}

export interface TrabalhoTecnico {
  id: string;
  empresa_id: string;
  projeto_id: string;
  imovel_id: string;
  titulo: string;
  tipo: WorkType;
  norma_aplicavel: 'ABNT NBR 14653-1' | 'ABNT NBR 14653-2' | 'ABNT NBR 14653-3' | 'ABNT NBR 13752';
  responsavel_id: string;
  status: 'pendente' | 'em_execucao' | 'em_revisao' | 'aprovado';
  prazo: string;
  descricao: string;
  criado_em: string;
}

export interface ElementoComparativo {
  id: string;
  projeto_id: string;
  imovel_id: string;
  identificador: string;
  fonte: string;
  tipo_dado: 'oferta' | 'transacao';
  endereco_bairro: string;
  area_m2: number;
  valor_total: number;
  fator_oferta: number;      // Ex: 0.90 para desconto de elasticidade de oferta
  fator_area: number;        // Fator de transposição de área
  fator_localizacao: number; // Fator de zona/localização
  fator_padrao: number;      // Fator de padrão construtivo
  fator_conservacao: number; // Fator de estado de conservação / idade
  data_coleta: string;
  url_referencia?: string;
  ativo: boolean;
  observacao?: string;
}

export interface DocumentoProjeto {
  id: string;
  empresa_id: string;
  projeto_id: string;
  imovel_id?: string;
  nome: string;
  categoria: 'matricula' | 'vistoria' | 'pesquisa_mercado' | 'calculo' | 'laudo_final' | 'art_rrt' | 'evidencia_fotografica';
  formato: string;
  tamanho_kb: number;
  versao: number;
  autor: string;
  hash_sha256: string;
  resumo_conteudo?: string;
  criado_em: string;
}

export interface Projeto {
  id: string;
  empresa_id: string;
  cliente_id: string;
  codigo: string;
  titulo: string;
  objetivo: string;
  status: ProjectStatus;
  responsavel_tecnico_id: string;
  norma_principal: 'ABNT NBR 14653-2' | 'ABNT NBR 14653-3';
  data_abertura: string;
  prazo_entrega: string;
  honorarios_estimados: number;
  observacoes?: string;
  origem: DataOrigin;
}

export interface KnowledgeChunk {
  id: string;
  source_id: string;
  indice: number;
  secao: string;
  conteudo: string;
  palavras_chave: string[];
}

export interface KnowledgeSource {
  id: string;
  empresa_id: string | null; // null = global / normativo da plataforma
  titulo: string;
  categoria: 'norma_abnt' | 'diretriz_ibape' | 'jurisprudencia' | 'modelo_laudo' | 'base_mercado' | 'manual_agente';
  codigo_referencia: string;
  versao: string;
  data_publicacao: string;
  departamentos_vinculados: AgentDepartmentId[];
  resumo: string;
  conteudo_integral: string;
  chunks: KnowledgeChunk[];
  atualizado_em: string;
}

export interface AgentDepartment {
  id: AgentDepartmentId;
  ordem: number;
  nome: string;
  descricao: string;
  responsabilidade_chave: string;
}

export interface AIAgent {
  id: string;
  departamento_id: AgentDepartmentId;
  nome: string;
  sigla: string;
  especialidade: string;
  is_coordenador: boolean;
  modelo_preferencial: string;
  suporta_visao: boolean;
  ativo: boolean;
  instrucoes_sistema: string;
  documentos_contexto_ids: string[];
  ferramentas_permitidas: string[];
  versao_prompt: string;
  atualizado_em: string;
}

export interface AgentExecutionTask {
  id: string;
  empresa_id: string;
  projeto_id?: string;
  agente_id: string;
  delegado_por_id?: string;
  titulo: string;
  status: 'aguardando' | 'executando' | 'concluida' | 'erro';
  entrada: string;
  saida?: string;
  fontes_citadas: Array<{ source_id: string; codigo: string; secao: string }>;
  provedor_ia: 'nvidia_nim' | 'gemini_fallback';
  modelo_utilizado: string;
  criado_em: string;
  concluido_em?: string;
}

export interface ChatMessage {
  id: string;
  empresa_id: string;
  projeto_id?: string;
  autor_tipo: 'usuario' | 'agente';
  agente_id?: string;
  agente_nome?: string;
  conteudo: string;
  delegacoes?: Array<{
    departamento_id: AgentDepartmentId;
    agente_nome: string;
    motivo: string;
  }>;
  fontes_citadas?: Array<{
    source_id: string;
    codigo: string;
    secao: string;
    trecho: string;
  }>;
  provedor_ia?: 'nvidia_nim' | 'gemini_fallback';
  modelo_utilizado?: string;
  criado_em: string;
}

export interface SupportSession {
  id: string;
  super_admin_id: string;
  super_admin_nome: string;
  empresa_alvo_id: string;
  empresa_alvo_nome: string;
  motivo: string;
  iniciada_em: string;
  expira_em: string;
  ativa: boolean;
}

export interface AuditLog {
  id: string;
  empresa_id: string | null;
  usuario_id: string;
  usuario_nome: string;
  role: UserRole;
  acao: string;
  entidade: string;
  entidade_id?: string;
  detalhes: string;
  suporte_session_id?: string;
  criado_em: string;
}

export interface AcademiaModulo {
  id: string;
  codigo: string;
  titulo: string;
  norma: string;
  duracao_min: number;
  nivel: 'fundamental' | 'intermediario' | 'avancado';
  resumo: string;
  topicos: string[];
  quiz: Array<{
    id: string;
    pergunta: string;
    opcoes: string[];
    correta_idx: number;
    explicacao: string;
  }>;
}

export interface AppState {
  empresas: Empresa[];
  usuarios: Usuario[];
  convites: Convite[];
  clientes: Cliente[];
  projetos: Projeto[];
  imoveis: Imovel[];
  trabalhos: TrabalhoTecnico[];
  comparativos: ElementoComparativo[];
  documentos: DocumentoProjeto[];
  knowledgeSources: KnowledgeSource[];
  departamentos: AgentDepartment[];
  agentes: AIAgent[];
  execucoes: AgentExecutionTask[];
  mensagensChat: ChatMessage[];
  auditLogs: AuditLog[];
  sessaoSuporteAtiva: SupportSession | null;
  academiaProgresso: Record<string, { concluido: boolean; nota?: number }>;
  supabaseConectado: boolean;
}
