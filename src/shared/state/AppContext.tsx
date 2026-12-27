import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { indexarDocumentoEmChunks } from '../../domains/conhecimento/rag';
import { isSupabaseConfigured } from '../../infrastructure/supabase/client';
import { createInitialSeedState } from '../data/seedData';
import type {
  AgentDepartmentId,
  AgentExecutionTask,
  AppState,
  ChatMessage,
  Cliente,
  Convite,
  DocumentoProjeto,
  ElementoComparativo,
  Empresa,
  Imovel,
  KnowledgeSource,
  Projeto,
  ProjectStatus,
  TrabalhoTecnico,
  UserRole,
  Usuario,
} from '../types/domain';
import { generateHashStub } from '../utils/format';

const STORAGE_KEY = 'laudoimob_rebuild_state_v1';

export type AppRoute =
  | 'operacao'
  | 'conhecimento'
  | 'ia'
  | 'administracao'
  | 'academia'
  | 'onboarding';

export interface ServerHealth {
  supabase_project_id: string;
  supabase_configured: boolean;
  nvidia_nim_configured: boolean;
  gemini_fallback_configured: boolean;
  extrator_producao_configured: boolean;
}

interface OnboardingPayload {
  empresa: Omit<Empresa, 'id' | 'criado_em' | 'origem'>;
  responsavel: Omit<Usuario, 'id' | 'empresa_id' | 'origem' | 'ativo'>;
  cliente: Omit<Cliente, 'id' | 'empresa_id' | 'criado_em' | 'origem'>;
  imovel: Omit<Imovel, 'id' | 'empresa_id' | 'cliente_id' | 'projeto_id' | 'origem'>;
  projeto: {
    titulo: string;
    objetivo: string;
    norma_principal: 'ABNT NBR 14653-2' | 'ABNT NBR 14653-3';
    prazo_entrega: string;
    honorarios_estimados: number;
  };
  documentosNomes: string[];
  usarEmpresaExistenteId?: string;
}

interface AppContextValue {
  state: AppState;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  usuarioAtual: Usuario;
  empresaAtual: Empresa;
  empresaContextoId: string;
  projetoSelecionadoId: string | null;
  setProjetoSelecionadoId: (id: string | null) => void;
  health: ServerHealth | null;
  alternarRoleDemo: (role: UserRole) => void;
  alternarEmpresaAtiva: (empresaId: string) => void;
  registrarAuditoria: (acao: string, entidade: string, detalhes: string, entidadeId?: string) => void;
  concluirOnboarding: (payload: OnboardingPayload) => string;
  criarCliente: (dados: Omit<Cliente, 'id' | 'empresa_id' | 'criado_em' | 'origem'>) => Cliente;
  criarProjeto: (dados: Omit<Projeto, 'id' | 'empresa_id' | 'codigo' | 'data_abertura' | 'origem'>) => Projeto;
  atualizarStatusProjeto: (projetoId: string, status: ProjectStatus) => void;
  criarTrabalhoTecnico: (dados: Omit<TrabalhoTecnico, 'id' | 'empresa_id' | 'criado_em'>) => void;
  atualizarStatusTrabalho: (trabalhoId: string, status: TrabalhoTecnico['status']) => void;
  adicionarComparativo: (dados: Omit<ElementoComparativo, 'id'>) => void;
  alternarAtivoComparativo: (id: string) => void;
  removerComparativo: (id: string) => void;
  adicionarDocumento: (dados: Omit<DocumentoProjeto, 'id' | 'empresa_id' | 'hash_sha256' | 'criado_em'>) => void;
  adicionarFonteConhecimento: (dados: {
    titulo: string;
    codigo_referencia: string;
    categoria: KnowledgeSource['categoria'];
    versao: string;
    resumo: string;
    conteudo_integral: string;
    departamentos_vinculados: AgentDepartmentId[];
    global: boolean;
  }) => void;
  alternarAtivoAgente: (agenteId: string) => void;
  atualizarInstrucoesAgente: (agenteId: string, instrucoes: string, versaoPrompt: string) => void;
  adicionarMensagemChat: (msg: Omit<ChatMessage, 'id' | 'criado_em'>) => ChatMessage;
  registrarExecucaoAgente: (exec: Omit<AgentExecutionTask, 'id' | 'criado_em'>) => void;
  iniciarSessaoSuporte: (empresaAlvoId: string, motivo: string) => void;
  encerrarSessaoSuporte: () => void;
  criarConvite: (email: string, role: UserRole) => void;
  atualizarStatusEmpresa: (empresaId: string, status: Empresa['status']) => void;
  concluirModuloAcademia: (moduloId: string, nota: number) => void;
  resetarDadosDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadPersistedState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.empresas) && Array.isArray(parsed.agentes)) {
        return {
          ...parsed,
          supabaseConectado: isSupabaseConfigured(),
        };
      }
    }
  } catch {
    // ignore invalid cache and start with clean seed
  }
  return {
    ...createInitialSeedState(),
    supabaseConectado: isSupabaseConfigured(),
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadPersistedState);
  const [route, setRoute] = useState<AppRoute>('operacao');
  const [usuarioAtualId, setUsuarioAtualId] = useState<string>('usr-super');
  const [empresaSelecionadaId, setEmpresaSelecionadaId] = useState<string>('emp-vertice');
  const [projetoSelecionadoId, setProjetoSelecionadoId] = useState<string | null>('proj-paulista');
  const [health, setHealth] = useState<ServerHealth | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
  }, [state]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealth(data as ServerHealth);
      })
      .catch(() => {
        // non-blocking health probe
      });
  }, []);

  const usuarioAtual = useMemo(() => {
    return state.usuarios.find((u) => u.id === usuarioAtualId) ?? state.usuarios[0];
  }, [state.usuarios, usuarioAtualId]);

  const empresaContextoId = state.sessaoSuporteAtiva?.ativa
    ? state.sessaoSuporteAtiva.empresa_alvo_id
    : empresaSelecionadaId;

  const empresaAtual = useMemo(() => {
    return state.empresas.find((e) => e.id === empresaContextoId) ?? state.empresas[0];
  }, [state.empresas, empresaContextoId]);

  function makeAudit(
    prev: AppState,
    acao: string,
    entidade: string,
    detalhes: string,
    entidadeId?: string,
    overrideEmpresaId?: string | null
  ) {
    return {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      empresa_id: overrideEmpresaId !== undefined ? overrideEmpresaId : empresaContextoId,
      usuario_id: usuarioAtual.id,
      usuario_nome: usuarioAtual.nome,
      role: usuarioAtual.role,
      acao,
      entidade,
      entidade_id: entidadeId,
      detalhes,
      suporte_session_id: prev.sessaoSuporteAtiva?.ativa ? prev.sessaoSuporteAtiva.id : undefined,
      criado_em: new Date().toISOString(),
    };
  }

  function registrarAuditoria(acao: string, entidade: string, detalhes: string, entidadeId?: string) {
    setState((prev) => ({
      ...prev,
      auditLogs: [makeAudit(prev, acao, entidade, detalhes, entidadeId), ...prev.auditLogs],
    }));
  }

  function alternarRoleDemo(role: UserRole) {
    const encontrado = state.usuarios.find((u) => u.role === role);
    if (encontrado) {
      setUsuarioAtualId(encontrado.id);
      if (role !== 'super_admin' && !state.sessaoSuporteAtiva?.ativa) {
        setEmpresaSelecionadaId(encontrado.empresa_id);
      }
    } else {
      setState((prev) => ({
        ...prev,
        usuarios: prev.usuarios.map((u) => (u.id === usuarioAtual.id ? { ...u, role } : u)),
      }));
    }
  }

  function alternarEmpresaAtiva(empresaId: string) {
    setEmpresaSelecionadaId(empresaId);
    const firstProj = state.projetos.find((p) => p.empresa_id === empresaId);
    setProjetoSelecionadoId(firstProj?.id ?? null);
  }

  function concluirOnboarding(payload: OnboardingPayload): string {
    const ts = Date.now();
    const empresaId = payload.usarEmpresaExistenteId || `emp-${ts}`;
    const userId = `usr-${ts}`;
    const clienteId = `cli-${ts}`;
    const projetoId = `proj-${ts}`;
    const imovelId = `imv-${ts}`;
    const codigoProjeto = `AV-${new Date().getFullYear()}-${String(state.projetos.length + 101)}`;

    setState((prev) => {
      const empresas = payload.usarEmpresaExistenteId
        ? prev.empresas
        : [
            ...prev.empresas,
            {
              ...payload.empresa,
              id: empresaId,
              criado_em: new Date().toISOString().slice(0, 10),
              origem: 'demo_ficticio' as const,
            },
          ];

      const novoUsuario: Usuario = {
        ...payload.responsavel,
        id: userId,
        empresa_id: empresaId,
        ativo: true,
        ultimo_acesso: new Date().toISOString(),
        origem: 'demo_ficticio',
      };

      const novoCliente: Cliente = {
        ...payload.cliente,
        id: clienteId,
        empresa_id: empresaId,
        criado_em: new Date().toISOString().slice(0, 10),
        origem: 'demo_ficticio',
      };

      const novoProjeto: Projeto = {
        id: projetoId,
        empresa_id: empresaId,
        cliente_id: clienteId,
        codigo: codigoProjeto,
        titulo: payload.projeto.titulo,
        objetivo: payload.projeto.objetivo,
        status: 'briefing',
        responsavel_tecnico_id: userId,
        norma_principal: payload.projeto.norma_principal,
        data_abertura: new Date().toISOString().slice(0, 10),
        prazo_entrega: payload.projeto.prazo_entrega,
        honorarios_estimados: payload.projeto.honorarios_estimados,
        origem: 'demo_ficticio',
      };

      const novoImovel: Imovel = {
        ...payload.imovel,
        id: imovelId,
        empresa_id: empresaId,
        cliente_id: clienteId,
        projeto_id: projetoId,
        origem: 'demo_ficticio',
      };

      const novoTrabalho: TrabalhoTecnico = {
        id: `trb-${ts}`,
        empresa_id: empresaId,
        projeto_id: projetoId,
        imovel_id: imovelId,
        titulo: `Avaliação Inicial (${payload.projeto.norma_principal})`,
        tipo:
          payload.projeto.norma_principal === 'ABNT NBR 14653-3'
            ? 'avaliacao_nbr14653_3'
            : 'avaliacao_nbr14653_2',
        norma_aplicavel: payload.projeto.norma_principal,
        responsavel_id: userId,
        status: 'pendente',
        prazo: payload.projeto.prazo_entrega,
        descricao: 'Trabalho técnico estruturado automaticamente no onboarding.',
        criado_em: new Date().toISOString().slice(0, 10),
      };

      const novosDocs: DocumentoProjeto[] = payload.documentosNomes
        .filter((n) => n.trim().length > 0)
        .map((nome, idx) => ({
          id: `doc-${ts}-${idx}`,
          empresa_id: empresaId,
          projeto_id: projetoId,
          imovel_id: imovelId,
          nome: nome.trim(),
          categoria: nome.toLowerCase().includes('matr') ? 'matricula' : 'evidencia_fotografica',
          formato: nome.split('.').pop()?.toUpperCase() || 'PDF',
          tamanho_kb: 420 + idx * 180,
          versao: 1,
          autor: novoUsuario.nome,
          hash_sha256: generateHashStub(`${projetoId}-${nome}-${idx}`),
          resumo_conteudo: 'Documento registrado durante o fluxo guiado de onboarding.',
          criado_em: new Date().toISOString().slice(0, 10),
        }));

      return {
        ...prev,
        empresas,
        usuarios: [...prev.usuarios, novoUsuario],
        clientes: [novoCliente, ...prev.clientes],
        projetos: [novoProjeto, ...prev.projetos],
        imoveis: [novoImovel, ...prev.imoveis],
        trabalhos: [novoTrabalho, ...prev.trabalhos],
        documentos: [...novosDocs, ...prev.documentos],
        auditLogs: [
          makeAudit(
            prev,
            'onboarding_concluido',
            'projeto',
            `Onboarding concluído: cliente ${novoCliente.nome_razao_social} → projeto ${codigoProjeto} → imóvel ${novoImovel.titulo}.`,
            projetoId,
            empresaId
          ),
          ...prev.auditLogs,
        ],
      };
    });

    setEmpresaSelecionadaId(empresaId);
    setProjetoSelecionadoId(projetoId);
    setRoute('operacao');
    return projetoId;
  }

  function criarCliente(dados: Omit<Cliente, 'id' | 'empresa_id' | 'criado_em' | 'origem'>): Cliente {
    const novo: Cliente = {
      ...dados,
      id: `cli-${Date.now()}`,
      empresa_id: empresaContextoId,
      criado_em: new Date().toISOString().slice(0, 10),
      origem: 'usuario_local',
    };
    setState((prev) => ({
      ...prev,
      clientes: [novo, ...prev.clientes],
      auditLogs: [
        makeAudit(prev, 'criacao_cliente', 'cliente', `Cliente cadastrado: ${novo.nome_razao_social}.`, novo.id),
        ...prev.auditLogs,
      ],
    }));
    return novo;
  }

  function criarProjeto(
    dados: Omit<Projeto, 'id' | 'empresa_id' | 'codigo' | 'data_abertura' | 'origem'>
  ): Projeto {
    const codigo = `AV-${new Date().getFullYear()}-${String(state.projetos.length + 101)}`;
    const novo: Projeto = {
      ...dados,
      id: `proj-${Date.now()}`,
      empresa_id: empresaContextoId,
      codigo,
      data_abertura: new Date().toISOString().slice(0, 10),
      origem: 'usuario_local',
    };
    setState((prev) => ({
      ...prev,
      projetos: [novo, ...prev.projetos],
      auditLogs: [
        makeAudit(prev, 'criacao_projeto', 'projeto', `Projeto criado: ${codigo} — ${novo.titulo}.`, novo.id),
        ...prev.auditLogs,
      ],
    }));
    setProjetoSelecionadoId(novo.id);
    return novo;
  }

  function atualizarStatusProjeto(projetoId: string, status: ProjectStatus) {
    setState((prev) => ({
      ...prev,
      projetos: prev.projetos.map((p) => (p.id === projetoId ? { ...p, status } : p)),
      auditLogs: [
        makeAudit(prev, 'alteracao_status_projeto', 'projeto', `Status do projeto atualizado para "${status}".`, projetoId),
        ...prev.auditLogs,
      ],
    }));
  }

  function criarTrabalhoTecnico(dados: Omit<TrabalhoTecnico, 'id' | 'empresa_id' | 'criado_em'>) {
    const novo: TrabalhoTecnico = {
      ...dados,
      id: `trb-${Date.now()}`,
      empresa_id: empresaContextoId,
      criado_em: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      trabalhos: [novo, ...prev.trabalhos],
      auditLogs: [
        makeAudit(prev, 'criacao_trabalho_tecnico', 'trabalho_tecnico', `Trabalho técnico criado: ${novo.titulo}.`, novo.id),
        ...prev.auditLogs,
      ],
    }));
  }

  function atualizarStatusTrabalho(trabalhoId: string, status: TrabalhoTecnico['status']) {
    setState((prev) => ({
      ...prev,
      trabalhos: prev.trabalhos.map((t) => (t.id === trabalhoId ? { ...t, status } : t)),
    }));
  }

  function adicionarComparativo(dados: Omit<ElementoComparativo, 'id'>) {
    const novo: ElementoComparativo = {
      ...dados,
      id: `cmp-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      comparativos: [...prev.comparativos, novo],
      auditLogs: [
        makeAudit(prev, 'adicao_comparativo', 'comparativo', `Elemento ${novo.identificador} adicionado (${novo.fonte}).`, novo.id),
        ...prev.auditLogs,
      ],
    }));
  }

  function alternarAtivoComparativo(id: string) {
    setState((prev) => ({
      ...prev,
      comparativos: prev.comparativos.map((c) => (c.id === id ? { ...c, ativo: !c.ativo } : c)),
    }));
  }

  function removerComparativo(id: string) {
    setState((prev) => ({
      ...prev,
      comparativos: prev.comparativos.filter((c) => c.id !== id),
    }));
  }

  function adicionarDocumento(
    dados: Omit<DocumentoProjeto, 'id' | 'empresa_id' | 'hash_sha256' | 'criado_em'>
  ) {
    const novo: DocumentoProjeto = {
      ...dados,
      id: `doc-${Date.now()}`,
      empresa_id: empresaContextoId,
      hash_sha256: generateHashStub(`${dados.projeto_id}-${dados.nome}-${Date.now()}`),
      criado_em: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      documentos: [novo, ...prev.documentos],
      auditLogs: [
        makeAudit(prev, 'upload_documento', 'documento', `Documento anexado: ${novo.nome} (v${novo.versao}).`, novo.id),
        ...prev.auditLogs,
      ],
    }));
  }

  function adicionarFonteConhecimento(dados: {
    titulo: string;
    codigo_referencia: string;
    categoria: KnowledgeSource['categoria'];
    versao: string;
    resumo: string;
    conteudo_integral: string;
    departamentos_vinculados: AgentDepartmentId[];
    global: boolean;
  }) {
    const id = `kb-${Date.now()}`;
    const novaFonte: KnowledgeSource = {
      id,
      empresa_id: dados.global ? null : empresaContextoId,
      titulo: dados.titulo,
      codigo_referencia: dados.codigo_referencia,
      categoria: dados.categoria,
      versao: dados.versao,
      data_publicacao: new Date().toISOString().slice(0, 10),
      departamentos_vinculados: dados.departamentos_vinculados,
      resumo: dados.resumo,
      conteudo_integral: dados.conteudo_integral,
      chunks: indexarDocumentoEmChunks(id, dados.conteudo_integral),
      atualizado_em: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      knowledgeSources: [novaFonte, ...prev.knowledgeSources],
      auditLogs: [
        makeAudit(
          prev,
          'indexacao_conhecimento',
          'knowledge_source',
          `Fonte ${novaFonte.codigo_referencia} indexada em ${novaFonte.chunks.length} chunks.`,
          id
        ),
        ...prev.auditLogs,
      ],
    }));
  }

  function alternarAtivoAgente(agenteId: string) {
    setState((prev) => ({
      ...prev,
      agentes: prev.agentes.map((a) => (a.id === agenteId ? { ...a, ativo: !a.ativo } : a)),
      auditLogs: [
        makeAudit(prev, 'toggle_agente', 'agente', `Status de ativação alterado para agente ${agenteId}.`, agenteId),
        ...prev.auditLogs,
      ],
    }));
  }

  function atualizarInstrucoesAgente(agenteId: string, instrucoes: string, versaoPrompt: string) {
    setState((prev) => ({
      ...prev,
      agentes: prev.agentes.map((a) =>
        a.id === agenteId
          ? {
              ...a,
              instrucoes_sistema: instrucoes,
              versao_prompt: versaoPrompt,
              atualizado_em: new Date().toISOString().slice(0, 10),
            }
          : a
      ),
      auditLogs: [
        makeAudit(prev, 'atualizacao_prompt_agente', 'agente', `Instruções do agente ${agenteId} atualizadas para v${versaoPrompt}.`, agenteId),
        ...prev.auditLogs,
      ],
    }));
  }

  function adicionarMensagemChat(msg: Omit<ChatMessage, 'id' | 'criado_em'>): ChatMessage {
    const nova: ChatMessage = {
      ...msg,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      criado_em: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      mensagensChat: [...prev.mensagensChat, nova],
    }));
    return nova;
  }

  function registrarExecucaoAgente(exec: Omit<AgentExecutionTask, 'id' | 'criado_em'>) {
    const nova: AgentExecutionTask = {
      ...exec,
      id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      criado_em: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      execucoes: [nova, ...prev.execucoes],
    }));
  }

  function iniciarSessaoSuporte(empresaAlvoId: string, motivo: string) {
    const alvo = state.empresas.find((e) => e.id === empresaAlvoId);
    if (!alvo || usuarioAtual.role !== 'super_admin') return;

    const sessionId = `sup-${Date.now()}`;
    const agora = new Date();
    const expira = new Date(agora.getTime() + 30 * 60 * 1000);

    setState((prev) => ({
      ...prev,
      sessaoSuporteAtiva: {
        id: sessionId,
        super_admin_id: usuarioAtual.id,
        super_admin_nome: usuarioAtual.nome,
        empresa_alvo_id: alvo.id,
        empresa_alvo_nome: alvo.nome,
        motivo,
        iniciada_em: agora.toISOString(),
        expira_em: expira.toISOString(),
        ativa: true,
      },
      auditLogs: [
        makeAudit(
          prev,
          'inicio_sessao_suporte',
          'sessao_suporte',
          `Sessão de suporte temporária (30 min) iniciada para ${alvo.nome}. Motivo: ${motivo}`,
          sessionId,
          alvo.id
        ),
        ...prev.auditLogs,
      ],
    }));

    const firstProj = state.projetos.find((p) => p.empresa_id === empresaAlvoId);
    setProjetoSelecionadoId(firstProj?.id ?? null);
  }

  function encerrarSessaoSuporte() {
    const sessao = state.sessaoSuporteAtiva;
    if (!sessao) return;
    setState((prev) => ({
      ...prev,
      sessaoSuporteAtiva: null,
      auditLogs: [
        makeAudit(
          prev,
          'encerramento_sessao_suporte',
          'sessao_suporte',
          `Sessão de suporte encerrada para ${sessao.empresa_alvo_nome}.`,
          sessao.id,
          sessao.empresa_alvo_id
        ),
        ...prev.auditLogs,
      ],
    }));
  }

  function criarConvite(email: string, role: UserRole) {
    const novo: Convite = {
      id: `inv-${Date.now()}`,
      empresa_id: empresaContextoId,
      email,
      role,
      status: 'pendente',
      criado_por: usuarioAtual.nome,
      criado_em: new Date().toISOString().slice(0, 10),
      expira_em: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      convites: [novo, ...prev.convites],
      auditLogs: [
        makeAudit(prev, 'criacao_convite', 'convite', `Convite emitido para ${email} (${role}).`, novo.id),
        ...prev.auditLogs,
      ],
    }));
  }

  function atualizarStatusEmpresa(empresaId: string, status: Empresa['status']) {
    setState((prev) => ({
      ...prev,
      empresas: prev.empresas.map((e) => (e.id === empresaId ? { ...e, status } : e)),
      auditLogs: [
        makeAudit(prev, 'alteracao_status_empresa', 'empresa', `Status da empresa alterado para ${status}.`, empresaId, empresaId),
        ...prev.auditLogs,
      ],
    }));
  }

  function concluirModuloAcademia(moduloId: string, nota: number) {
    setState((prev) => ({
      ...prev,
      academiaProgresso: {
        ...prev.academiaProgresso,
        [moduloId]: { concluido: nota >= 70, nota },
      },
    }));
  }

  function resetarDadosDemo() {
    localStorage.removeItem(STORAGE_KEY);
    const fresh = createInitialSeedState();
    setState(fresh);
    setEmpresaSelecionadaId('emp-vertice');
    setProjetoSelecionadoId('proj-paulista');
    setRoute('operacao');
  }

  return (
    <AppContext.Provider
      value={{
        state,
        route,
        setRoute,
        usuarioAtual,
        empresaAtual,
        empresaContextoId,
        projetoSelecionadoId,
        setProjetoSelecionadoId,
        health,
        alternarRoleDemo,
        alternarEmpresaAtiva,
        registrarAuditoria,
        concluirOnboarding,
        criarCliente,
        criarProjeto,
        atualizarStatusProjeto,
        criarTrabalhoTecnico,
        atualizarStatusTrabalho,
        adicionarComparativo,
        alternarAtivoComparativo,
        removerComparativo,
        adicionarDocumento,
        adicionarFonteConhecimento,
        alternarAtivoAgente,
        atualizarInstrucoesAgente,
        adicionarMensagemChat,
        registrarExecucaoAgente,
        iniciarSessaoSuporte,
        encerrarSessaoSuporte,
        criarConvite,
        atualizarStatusEmpresa,
        concluirModuloAcademia,
        resetarDadosDemo,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser utilizado dentro de AppProvider');
  return ctx;
}
