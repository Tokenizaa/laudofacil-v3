import { useMemo, useState } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import { buscarContextoRAG } from './rag';
import { useApp } from '../../shared/state/AppContext';
import type { AgentDepartmentId, KnowledgeSource } from '../../shared/types/domain';
import { formatDateBR } from '../../shared/utils/format';

export function ConhecimentoView() {
  const { state, empresaContextoId, adicionarFonteConhecimento } = useApp();
  const [consulta, setConsulta] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('todas');
  const [fonteSelecionadaId, setFonteSelecionadaId] = useState<string>(
    state.knowledgeSources[0]?.id ?? ''
  );
  const [showNovaFonte, setShowNovaFonte] = useState(false);

  // Nova fonte form
  const [titulo, setTitulo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [categoria, setCategoria] = useState<KnowledgeSource['categoria']>('modelo_laudo');
  const [versao, setVersao] = useState('1.0');
  const [resumo, setResumo] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [deptoVinculado, setDeptoVinculado] = useState<AgentDepartmentId>('engenharia_avaliacoes');

  const fontesVisiveis = useMemo(() => {
    return state.knowledgeSources
      .filter((f) => f.empresa_id === null || f.empresa_id === empresaContextoId)
      .filter((f) => (categoriaFiltro === 'todas' ? true : f.categoria === categoriaFiltro));
  }, [state.knowledgeSources, empresaContextoId, categoriaFiltro]);

  const resultadosBusca = useMemo(() => {
    if (!consulta.trim()) return [];
    return buscarContextoRAG(fontesVisiveis, consulta, {
      empresaId: empresaContextoId,
      limite: 6,
    });
  }, [fontesVisiveis, consulta, empresaContextoId]);

  const fonteAtiva = useMemo(
    () => fontesVisiveis.find((f) => f.id === fonteSelecionadaId) ?? fontesVisiveis[0] ?? null,
    [fontesVisiveis, fonteSelecionadaId]
  );

  function handleCriarFonte(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim() || !codigo.trim() || !conteudo.trim()) return;
    adicionarFonteConhecimento({
      titulo: titulo.trim(),
      codigo_referencia: codigo.trim(),
      categoria,
      versao: versao.trim() || '1.0',
      resumo: resumo.trim() || 'Fonte técnica cadastrada na biblioteca.',
      conteudo_integral: conteudo.trim(),
      departamentos_vinculados: [deptoVinculado],
      global: false,
    });
    setTitulo('');
    setCodigo('');
    setResumo('');
    setConteudo('');
    setShowNovaFonte(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Biblioteca técnica, normas e indexação RAG
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Os agentes consultam prioritariamente estas fontes e seus chunks indexados antes de formular respostas técnicas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNovaFonte((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar fonte
        </button>
      </div>

      {/* Add Source Form */}
      {showNovaFonte && (
        <form
          onSubmit={handleCriarFonte}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Indexar nova fonte técnica (exclusiva desta empresa)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título da fonte *"
              className="sm:col-span-2 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="Código ref. (ex.: INT-01)"
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as KnowledgeSource['categoria'])}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="modelo_laudo">Modelo de laudo</option>
              <option value="norma_abnt">Norma ABNT</option>
              <option value="diretriz_ibape">Diretriz IBAPE</option>
              <option value="jurisprudencia">Jurisprudência</option>
              <option value="base_mercado">Base de mercado</option>
              <option value="manual_agente">Manual de agente</option>
            </select>
            <select
              value={deptoVinculado}
              onChange={(e) => setDeptoVinculado(e.target.value as AgentDepartmentId)}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {state.departamentos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
            <input
              value={versao}
              onChange={(e) => setVersao(e.target.value)}
              placeholder="Versão (ex.: 1.0)"
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <input
            value={resumo}
            onChange={(e) => setResumo(e.target.value)}
            placeholder="Resumo executivo"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={5}
            value={conteudo}
            onChange={(e) => setConteudo(e.target.value)}
            placeholder="Cole o texto técnico separado por seções numeradas (ex.: 1. Objetivo...) para indexação automática em chunks."
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNovaFonte(false)}
              className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Indexar e salvar
            </button>
          </div>
        </form>
      )}

      {/* Live Semantic/Lexical RAG Search */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder="Testar recuperação contextual (ex.: grau III precisão, Ross-Heidecke, Chauvenet)..."
              aria-label="Pesquisar na base de conhecimento"
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900"
            />
          </div>
          <select
            value={categoriaFiltro}
            onChange={(e) => setCategoriaFiltro(e.target.value)}
            aria-label="Filtrar categoria"
            className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700"
          >
            <option value="todas">Todas as categorias</option>
            <option value="norma_abnt">Normas ABNT</option>
            <option value="diretriz_ibape">Diretrizes IBAPE</option>
            <option value="manual_agente">Manuais de agentes</option>
            <option value="modelo_laudo">Modelos de laudo</option>
          </select>
        </div>

        {consulta.trim() && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-500">
              {resultadosBusca.length} trecho(s) recuperado(s) para “{consulta}”
            </div>
            {resultadosBusca.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum trecho encontrado.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {resultadosBusca.map((res, idx) => (
                  <li key={`${res.source_id}-${idx}`} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => setFonteSelecionadaId(res.source_id)}
                      className="text-left w-full hover:bg-slate-50 rounded p-1.5 -m-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-blue-700">
                          {res.codigo_referencia} · {res.secao}
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          Relevância {res.score}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700 line-clamp-2">{res.conteudo}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Sources Split Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {fontesVisiveis.map((src) => {
            const active = src.id === fonteAtiva?.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setFonteSelecionadaId(src.id)}
                className={`w-full text-left p-4 transition-colors ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-medium text-blue-700">
                    {src.codigo_referencia}
                  </span>
                  <span className="text-slate-500 font-mono tabular-nums">
                    {src.chunks.length} chunks
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{src.titulo}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {src.empresa_id === null ? 'Global / Plataforma' : 'Exclusivo da empresa'} · v{src.versao} · {formatDateBR(src.atualizado_em)}
                </div>
              </button>
            );
          })}
        </div>

        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          {!fonteAtiva ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Selecione uma fonte para inspecionar seus chunks indexados.
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{fonteAtiva.codigo_referencia}</span>
                  <span aria-hidden="true">·</span>
                  <span>Versão {fonteAtiva.versao}</span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                  {fonteAtiva.titulo}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{fonteAtiva.resumo}</p>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-700">
                  Chunks indexados ({fonteAtiva.chunks.length})
                </h4>
                <div className="space-y-3">
                  {fonteAtiva.chunks.map((chunk) => (
                    <article
                      key={chunk.id}
                      className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800">{chunk.secao}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          #{chunk.indice}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                        {chunk.conteudo}
                      </p>
                      <div className="text-[11px] text-slate-500 pt-1">
                        Palavras-chave: {chunk.palavras_chave.slice(0, 6).join(' · ')}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
