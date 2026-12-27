import { useMemo, useState } from 'react';
import { Bot, History, Send, Settings2, GitBranch } from 'lucide-react';
import { buscarContextoRAG } from '../conhecimento/rag';
import { calcularAvaliacaoNBR14653 } from '../engenharia/nbr14653';
import { useApp } from '../../shared/state/AppContext';
import type { AIAgent } from '../../shared/types/domain';
import { formatBRL, formatDateBR } from '../../shared/utils/format';

type IATab = 'chat' | 'catalogo' | 'execucoes';

export function IAView() {
  const {
    state,
    empresaContextoId,
    projetoSelecionadoId,
    setProjetoSelecionadoId,
    health,
    adicionarMensagemChat,
    registrarExecucaoAgente,
    alternarAtivoAgente,
    atualizarInstrucoesAgente,
  } = useApp();

  const [tab, setTab] = useState<IATab>('chat');
  const [agenteSelecionadoId, setAgenteSelecionadoId] = useState<string>('ag-coordenador');
  const [inputMsg, setInputMsg] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erroIA, setErroIA] = useState<string | null>(null);

  // Prompt editor state
  const [editingAgent, setEditingAgent] = useState<AIAgent | null>(null);
  const [draftInstrucoes, setDraftInstrucoes] = useState('');
  const [draftVersao, setDraftVersao] = useState('');

  const projetosEmpresa = useMemo(
    () => state.projetos.filter((p) => p.empresa_id === empresaContextoId),
    [state.projetos, empresaContextoId]
  );

  const projetoAtivo = useMemo(
    () => projetosEmpresa.find((p) => p.id === projetoSelecionadoId) ?? projetosEmpresa[0] ?? null,
    [projetosEmpresa, projetoSelecionadoId]
  );

  const agenteAtivo = useMemo(
    () => state.agentes.find((a) => a.id === agenteSelecionadoId) ?? state.agentes[0],
    [state.agentes, agenteSelecionadoId]
  );

  const mensagensContexto = useMemo(
    () => state.mensagensChat.filter((m) => m.empresa_id === empresaContextoId),
    [state.mensagensChat, empresaContextoId]
  );

  const execucoesEmpresa = useMemo(
    () => state.execucoes.filter((e) => e.empresa_id === empresaContextoId),
    [state.execucoes, empresaContextoId]
  );

  async function enviarMensagem(textoOverride?: string, agenteOverride?: AIAgent) {
    const texto = (textoOverride ?? inputMsg).trim();
    const agent = agenteOverride ?? agenteAtivo;
    if (!texto || !agent || enviando) return;

    setErroIA(null);
    setEnviando(true);
    if (!textoOverride) setInputMsg('');

    adicionarMensagemChat({
      empresa_id: empresaContextoId,
      projeto_id: projetoAtivo?.id,
      autor_tipo: 'usuario',
      conteudo: texto,
    });

    try {
      // 1. Recupera contexto normativo pertinente (RAG determinístico)
      const ragAchados = buscarContextoRAG(state.knowledgeSources, texto, {
        departamentoId: agent.departamento_id,
        empresaId: empresaContextoId,
        limite: 4,
      });

      // 2. Anexa contexto real do projeto e cálculo determinístico
      let projetoContexto: Record<string, unknown> | undefined;
      if (projetoAtivo) {
        const cliente = state.clientes.find((c) => c.id === projetoAtivo.cliente_id);
        const imovel = state.imoveis.find((i) => i.projeto_id === projetoAtivo.id);
        const comps = state.comparativos.filter((c) => c.projeto_id === projetoAtivo.id);
        const docs = state.documentos.filter((d) => d.projeto_id === projetoAtivo.id);
        const nbr = calcularAvaliacaoNBR14653(comps, imovel?.area_privativa_m2 ?? 100);

        projetoContexto = {
          codigo: projetoAtivo.codigo,
          titulo: projetoAtivo.titulo,
          norma_principal: projetoAtivo.norma_principal,
          cliente_nome: cliente?.nome_razao_social,
          imovel_titulo: imovel?.titulo,
          area_privativa_m2: imovel?.area_privativa_m2,
          resumo_calculo:
            nbr.total_elementos_saneados > 0
              ? `Valor estimado ${formatBRL(nbr.valor_total_estimado)} (${formatBRL(nbr.media_homogeneizada)}/m²), ${nbr.total_elementos_saneados} dados saneados de ${nbr.total_elementos_informados}, CV ${nbr.coeficiente_variacao_pct.toFixed(1)}%, Amplitude IC 80% ${nbr.amplitude_ic_80_pct.toFixed(1)}%, Precisão ${nbr.grau_precisao}, Fundamentação ${nbr.grau_fundamentacao}.`
              : 'Sem elementos comparativos ativos ainda.',
          documentos_resumo:
            docs.length > 0 ? docs.map((d) => `${d.nome} (${d.categoria})`).join(', ') : 'Nenhum documento anexado.',
        };
      }

      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: texto,
          agente: {
            id: agent.id,
            nome: agent.nome,
            departamento_id: agent.departamento_id,
            especialidade: agent.especialidade,
            is_coordenador: agent.is_coordenador,
            instrucoes_sistema: agent.instrucoes_sistema,
            modelo_preferencial: agent.modelo_preferencial,
            suporta_visao: agent.suporta_visao,
          },
          projetoContexto,
          ragChunks: ragAchados.map((r) => ({
            source_id: r.source_id,
            codigo_referencia: r.codigo_referencia,
            secao: r.secao,
            conteudo: r.conteudo,
          })),
          historicoRecente: mensagensContexto.slice(-4).map((m) => ({
            autor: m.autor_tipo === 'usuario' ? 'Usuário' : m.agente_nome ?? 'Agente',
            conteudo: m.conteudo,
          })),
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Erro ao consultar o provedor de IA.');
      }

      const fontesCitadas = ragAchados.map((r) => ({
        source_id: r.source_id,
        codigo: r.codigo_referencia,
        secao: r.secao,
        trecho: r.conteudo.slice(0, 140),
      }));

      adicionarMensagemChat({
        empresa_id: empresaContextoId,
        projeto_id: projetoAtivo?.id,
        autor_tipo: 'agente',
        agente_id: agent.id,
        agente_nome: agent.nome,
        conteudo: data.resposta,
        delegacoes: data.delegacoes ?? [],
        fontes_citadas: fontesCitadas,
        provedor_ia: data.provedor_ia,
        modelo_utilizado: data.modelo_utilizado,
      });

      registrarExecucaoAgente({
        empresa_id: empresaContextoId,
        projeto_id: projetoAtivo?.id,
        agente_id: agent.id,
        titulo: `${agent.sigla}: ${texto.slice(0, 64)}`,
        status: 'concluida',
        entrada: texto,
        saida: data.resposta,
        fontes_citadas: fontesCitadas.map((f) => ({
          source_id: f.source_id,
          codigo: f.codigo,
          secao: f.secao,
        })),
        provedor_ia: data.provedor_ia,
        modelo_utilizado: data.modelo_utilizado,
        concluido_em: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro inesperado ao consultar agentes.';
      setErroIA(message);
      registrarExecucaoAgente({
        empresa_id: empresaContextoId,
        projeto_id: projetoAtivo?.id,
        agente_id: agent.id,
        titulo: `Falha (${agent.sigla}): ${texto.slice(0, 50)}`,
        status: 'erro',
        entrada: texto,
        saida: message,
        fontes_citadas: [],
        provedor_ia: health?.nvidia_nim_configured ? 'nvidia_nim' : 'gemini_fallback',
        modelo_utilizado: agent.modelo_preferencial,
      });
    } finally {
      setEnviando(false);
    }
  }

  function salvarEdicaoPrompt() {
    if (!editingAgent) return;
    atualizarInstrucoesAgente(editingAgent.id, draftInstrucoes, draftVersao);
    setEditingAgent(null);
  }

  const provedorLabel = health?.nvidia_nim_configured
    ? 'NVIDIA NIM ativo (prioritário)'
    : 'Gemini server-side ativo (fallback de NVIDIA NIM)';

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Sistema multiagente — 8 departamentos técnicos
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Orquestração: {provedorLabel} · Cálculos sempre determinísticos · RAG conectado
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'chat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            Chat e coordenação
          </button>
          <button
            type="button"
            onClick={() => setTab('catalogo')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'catalogo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Departamentos ({state.departamentos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('execucoes')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'execucoes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Execuções ({execucoesEmpresa.length})
          </button>
        </div>
      </div>

      {tab === 'chat' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Specialist Selector */}
          <aside className="xl:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <label htmlFor="chat-proj-ctx" className="block text-xs font-medium text-slate-700">
                Projeto em contexto
              </label>
              <select
                id="chat-proj-ctx"
                value={projetoAtivo?.id ?? ''}
                onChange={(e) => setProjetoSelecionadoId(e.target.value || null)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {projetosEmpresa.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} — {p.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {state.agentes.map((ag) => {
                const depto = state.departamentos.find((d) => d.id === ag.departamento_id);
                const selected = ag.id === agenteAtivo.id;
                return (
                  <button
                    key={ag.id}
                    type="button"
                    disabled={!ag.ativo}
                    onClick={() => setAgenteSelecionadoId(ag.id)}
                    className={`w-full text-left px-4 py-3 transition-colors disabled:opacity-50 ${
                      selected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{ag.nome}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {ag.is_coordenador ? 'COORD' : ag.sigla}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 line-clamp-1">
                      {depto?.nome}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Integrated Chat Panel */}
          <section className="xl:col-span-8 flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden min-h-[580px] max-h-[700px]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <div className="text-sm font-semibold text-slate-900">{agenteAtivo.nome}</div>
                <div className="text-xs text-slate-600">
                  {agenteAtivo.especialidade} · v{agenteAtivo.versao_prompt}
                </div>
              </div>
              {projetoAtivo && (
                <span className="font-mono text-xs text-blue-800">
                  Contexto: {projetoAtivo.codigo}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {mensagensContexto.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.autor_tipo === 'usuario' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                      m.autor_tipo === 'usuario'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-900'
                    }`}
                  >
                    {m.autor_tipo === 'agente' && (
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-800">{m.agente_nome}</span>
                        {m.modelo_utilizado && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{m.modelo_utilizado}</span>
                          </>
                        )}
                      </div>
                    )}
                    <div className="whitespace-pre-line">{m.conteudo}</div>

                    {m.fontes_citadas && m.fontes_citadas.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 text-[11px] text-slate-600 space-y-1">
                        <div className="font-semibold text-slate-700">Fontes consultadas:</div>
                        {m.fontes_citadas.map((f, i) => (
                          <div key={`${m.id}-f-${i}`} className="font-mono">
                            {f.codigo} — {f.secao}
                          </div>
                        ))}
                      </div>
                    )}

                    {m.delegacoes && m.delegacoes.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 space-y-2">
                        <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                          Delegações sugeridas pelo coordenador:
                        </div>
                        {m.delegacoes.map((del, i) => {
                          const targetAgent = state.agentes.find(
                            (a) => a.departamento_id === del.departamento_id && a.ativo
                          );
                          return (
                            <div
                              key={`${m.id}-del-${i}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded bg-white border border-slate-200 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900">{del.agente_nome}</div>
                                <div className="text-slate-600">{del.motivo}</div>
                              </div>
                              {targetAgent && (
                                <button
                                  type="button"
                                  disabled={enviando}
                                  onClick={() => {
                                    setAgenteSelecionadoId(targetAgent.id);
                                    void enviarMensagem(
                                      `Executar demanda delegada pelo Coordenador: ${del.motivo}`,
                                      targetAgent
                                    );
                                  }}
                                  className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                                >
                                  Delegar agora
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {enviando && (
                <div className="text-xs text-slate-500 animate-pulse">
                  Consultando base de conhecimento e executando {agenteAtivo.nome}...
                </div>
              )}
              {erroIA && (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {erroIA}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void enviarMensagem();
              }}
              className="p-4 border-t border-slate-200 bg-white space-y-2"
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setInputMsg(
                      'Faça uma auditoria normativa do projeto atual considerando o Grau de Precisão e Fundamentação da ABNT NBR 14653-2 e indique quais departamentos devem revisar.'
                    )
                  }
                  className="text-[11px] text-blue-700 hover:underline"
                >
                  Auditoria NBR 14653-2
                </button>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setInputMsg('Quais documentos obrigatórios faltam no dossiê deste projeto?')
                  }
                  className="text-[11px] text-blue-700 hover:underline"
                >
                  Checklist documental
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  placeholder={`Enviar instrução para ${agenteAtivo.nome}...`}
                  aria-label="Mensagem para agente"
                  className="flex-1 rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={enviando || !inputMsg.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Enviar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {tab === 'catalogo' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.departamentos.map((depto) => {
              const agente = state.agentes.find((a) => a.departamento_id === depto.id);
              if (!agente) return null;
              return (
                <article
                  key={depto.id}
                  className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono">0{depto.ordem}. {agente.sigla}</span>
                      <span>{agente.ativo ? 'Ativo' : 'Desativado'} · v{agente.versao_prompt}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{depto.nome}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{depto.descricao}</p>
                    <div className="text-[11px] text-slate-500 pt-1">
                      Modelo preferencial: <span className="font-mono">{agente.modelo_preferencial}</span>
                      {agente.suporta_visao ? ' · Visão habilitada' : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setAgenteSelecionadoId(agente.id);
                        setTab('chat');
                      }}
                      className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Conversar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAgent(agente);
                        setDraftInstrucoes(agente.instrucoes_sistema);
                        setDraftVersao(agente.versao_prompt);
                      }}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Editar instruções
                    </button>
                    <button
                      type="button"
                      onClick={() => alternarAtivoAgente(agente.id)}
                      className="text-xs text-slate-600 hover:text-slate-900 ml-auto"
                    >
                      {agente.ativo ? 'Desativar' : 'Ativar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {editingAgent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <div className="w-full max-w-xl rounded-lg bg-white border border-slate-200 p-6 space-y-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Instruções persistidas — {editingAgent.nome}
                </h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Versão do prompt</label>
                  <input
                    value={draftVersao}
                    onChange={(e) => setDraftVersao(e.target.value)}
                    className="w-32 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Instruções de sistema</label>
                  <textarea
                    rows={6}
                    value={draftInstrucoes}
                    onChange={(e) => setDraftInstrucoes(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAgent(null)}
                    className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={salvarEdicaoPrompt}
                    className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Salvar versão
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'execucoes' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Data</th>
                <th className="text-left font-medium px-4 py-2.5">Agente / Tarefa</th>
                <th className="text-left font-medium px-4 py-2.5">Provedor / Modelo</th>
                <th className="text-left font-medium px-4 py-2.5">Fontes</th>
                <th className="text-left font-medium px-4 py-2.5">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {execucoesEmpresa.map((exec) => {
                const ag = state.agentes.find((a) => a.id === exec.agente_id);
                return (
                  <tr key={exec.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap text-slate-600">
                      {formatDateBR(exec.criado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{ag?.nome ?? exec.agente_id}</div>
                      <div className="text-slate-600 line-clamp-1">{exec.titulo}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                      {exec.provedor_ia === 'nvidia_nim' ? 'NVIDIA NIM' : 'Gemini Fallback'} · {exec.modelo_utilizado}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {exec.fontes_citadas.length} fonte(s)
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-900">
                      {exec.status === 'concluida' ? 'Concluída' : exec.status === 'erro' ? 'Erro' : exec.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
