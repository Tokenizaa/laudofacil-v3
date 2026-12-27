import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  FolderOpen,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  calcularAvaliacaoNBR14653,
  calcularRossHeidecke,
} from '../engenharia/nbr14653';
import { gerarDossieZIP } from '../engenharia/dossie';
import { PropertyPhoto } from '../../shared/components/PropertyPhoto';
import { useApp } from '../../shared/state/AppContext';
import type { ProjectStatus, TrabalhoTecnico, WorkType } from '../../shared/types/domain';
import { formatBRL, formatBRLFull, formatDateBR, formatNumberBR } from '../../shared/utils/format';

type WorkspaceTab = 'visao_geral' | 'trabalhos' | 'calculos' | 'documentos' | 'dossie';

const STATUS_LABEL: Record<ProjectStatus, string> = {
  briefing: 'Briefing',
  pesquisa_mercado: 'Pesquisa de mercado',
  vistoria: 'Vistoria',
  calculo_modelagem: 'Cálculo e modelagem',
  revisao_tecnica: 'Revisão técnica',
  concluido: 'Concluído',
};

const TRAB_STATUS_LABEL: Record<TrabalhoTecnico['status'], string> = {
  pendente: 'Pendente',
  em_execucao: 'Em execução',
  em_revisao: 'Em revisão',
  aprovado: 'Aprovado',
};

export function OperacaoView() {
  const {
    state,
    empresaAtual,
    empresaContextoId,
    projetoSelecionadoId,
    setProjetoSelecionadoId,
    setRoute,
    atualizarStatusProjeto,
    criarTrabalhoTecnico,
    atualizarStatusTrabalho,
    adicionarComparativo,
    alternarAtivoComparativo,
    removerComparativo,
    adicionarDocumento,
    registrarAuditoria,
  } = useApp();

  const [tab, setTab] = useState<WorkspaceTab>('visao_geral');
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<ProjectStatus | 'todos'>('todos');
  const [criterioSaneamento, setCriterioSaneamento] = useState<'chauvenet' | 'iqr_30' | 'nenhum'>('chauvenet');

  // Form states — Trabalho técnico
  const [showNovoTrabalho, setShowNovoTrabalho] = useState(false);
  const [trbTitulo, setTrbTitulo] = useState('');
  const [trbTipo, setTrbTipo] = useState<WorkType>('avaliacao_nbr14653_2');
  const [trbPrazo, setTrbPrazo] = useState('2027-01-20');
  const [trbDesc, setTrbDesc] = useState('');

  // Form states — Comparativo
  const [showNovoComp, setShowNovoComp] = useState(false);
  const [cmpId, setCmpId] = useState('');
  const [cmpFonte, setCmpFonte] = useState('ZAP Imóveis');
  const [cmpBairro, setCmpBairro] = useState('');
  const [cmpArea, setCmpArea] = useState('400');
  const [cmpValor, setCmpValor] = useState('7800000');
  const [cmpFOferta, setCmpFOferta] = useState('0.90');
  const [cmpTipo, setCmpTipo] = useState<'oferta' | 'transacao'>('oferta');

  // Form states — Ross-Heidecke
  const [valorNovoReprod, setValorNovoReprod] = useState('4200000');

  // Form states — Documento
  const [showNovoDoc, setShowNovoDoc] = useState(false);
  const [docNome, setDocNome] = useState('');
  const [docCat, setDocCat] = useState<'matricula' | 'vistoria' | 'art_rrt' | 'evidencia_fotografica' | 'laudo_final'>('vistoria');
  const [docResumo, setDocResumo] = useState('');

  // Dossiê export state
  const [exportandoZip, setExportandoZip] = useState(false);
  const [ultimoManifesto, setUltimoManifesto] = useState<string | null>(null);

  const clientesEmpresa = useMemo(
    () => state.clientes.filter((c) => c.empresa_id === empresaContextoId),
    [state.clientes, empresaContextoId]
  );

  const projetosEmpresa = useMemo(() => {
    return state.projetos
      .filter((p) => p.empresa_id === empresaContextoId)
      .filter((p) => (filtroStatus === 'todos' ? true : p.status === filtroStatus))
      .filter((p) => {
        if (!busca.trim()) return true;
        const q = busca.toLowerCase();
        const cli = clientesEmpresa.find((c) => c.id === p.cliente_id);
        return (
          p.titulo.toLowerCase().includes(q) ||
          p.codigo.toLowerCase().includes(q) ||
          (cli?.nome_razao_social.toLowerCase().includes(q) ?? false)
        );
      });
  }, [state.projetos, empresaContextoId, filtroStatus, busca, clientesEmpresa]);

  const projetoAtivo = useMemo(() => {
    const porId = state.projetos.find(
      (p) => p.id === projetoSelecionadoId && p.empresa_id === empresaContextoId
    );
    return porId ?? projetosEmpresa[0] ?? null;
  }, [state.projetos, projetoSelecionadoId, empresaContextoId, projetosEmpresa]);

  const clienteAtivo = useMemo(
    () => state.clientes.find((c) => c.id === projetoAtivo?.cliente_id) ?? null,
    [state.clientes, projetoAtivo]
  );

  const imovelAtivo = useMemo(
    () => state.imoveis.find((i) => i.projeto_id === projetoAtivo?.id) ?? null,
    [state.imoveis, projetoAtivo]
  );

  const responsavelAtivo = useMemo(
    () => state.usuarios.find((u) => u.id === projetoAtivo?.responsavel_tecnico_id) ?? null,
    [state.usuarios, projetoAtivo]
  );

  const trabalhosAtivos = useMemo(
    () => state.trabalhos.filter((t) => t.projeto_id === projetoAtivo?.id),
    [state.trabalhos, projetoAtivo]
  );

  const comparativosAtivos = useMemo(
    () => state.comparativos.filter((c) => c.projeto_id === projetoAtivo?.id),
    [state.comparativos, projetoAtivo]
  );

  const documentosAtivos = useMemo(
    () => state.documentos.filter((d) => d.projeto_id === projetoAtivo?.id),
    [state.documentos, projetoAtivo]
  );

  const resultadoNBR = useMemo(() => {
    return calcularAvaliacaoNBR14653(
      comparativosAtivos,
      imovelAtivo?.area_privativa_m2 ?? 100,
      criterioSaneamento
    );
  }, [comparativosAtivos, imovelAtivo, criterioSaneamento]);

  const rossHeidecke = useMemo(() => {
    if (!imovelAtivo) return undefined;
    return calcularRossHeidecke(
      Math.max(Number(valorNovoReprod) || 0, 0),
      imovelAtivo.idade_aparente_anos,
      imovelAtivo.vida_util_anos,
      imovelAtivo.estado_conservacao,
      0.2
    );
  }, [imovelAtivo, valorNovoReprod]);

  function handleCriarTrabalho(e: React.FormEvent) {
    e.preventDefault();
    if (!projetoAtivo || !imovelAtivo || !trbTitulo.trim()) return;
    criarTrabalhoTecnico({
      projeto_id: projetoAtivo.id,
      imovel_id: imovelAtivo.id,
      titulo: trbTitulo.trim(),
      tipo: trbTipo,
      norma_aplicavel: projetoAtivo.norma_principal,
      responsavel_id: responsavelAtivo?.id ?? state.usuarios[0].id,
      status: 'pendente',
      prazo: trbPrazo,
      descricao: trbDesc.trim() || 'Atividade técnica vinculada ao projeto.',
    });
    setTrbTitulo('');
    setTrbDesc('');
    setShowNovoTrabalho(false);
  }

  function handleCriarComparativo(e: React.FormEvent) {
    e.preventDefault();
    if (!projetoAtivo || !imovelAtivo) return;
    const area = Number(cmpArea);
    const valor = Number(cmpValor);
    const fOferta = Number(cmpFOferta);
    if (area <= 0 || valor <= 0 || fOferta <= 0) return;

    adicionarComparativo({
      projeto_id: projetoAtivo.id,
      imovel_id: imovelAtivo.id,
      identificador: cmpId.trim() || `EL-${String(comparativosAtivos.length + 1).padStart(2, '0')}`,
      fonte: cmpFonte.trim() || 'Pesquisa de mercado',
      tipo_dado: cmpTipo,
      endereco_bairro: cmpBairro.trim() || imovelAtivo.bairro,
      area_m2: area,
      valor_total: valor,
      fator_oferta: cmpTipo === 'transacao' ? 1 : fOferta,
      fator_area: 1,
      fator_localizacao: 1,
      fator_padrao: 1,
      fator_conservacao: 1,
      data_coleta: new Date().toISOString().slice(0, 10),
      ativo: true,
    });
    setCmpId('');
    setCmpBairro('');
    setShowNovoComp(false);
  }

  function handleCriarDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!projetoAtivo || !docNome.trim()) return;
    const ext = docNome.split('.').pop()?.toUpperCase() || 'PDF';
    adicionarDocumento({
      projeto_id: projetoAtivo.id,
      imovel_id: imovelAtivo?.id,
      nome: docNome.trim(),
      categoria: docCat,
      formato: ext,
      tamanho_kb: 520,
      versao: 1,
      autor: responsavelAtivo?.nome ?? 'Responsável Técnico',
      resumo_conteudo: docResumo.trim() || 'Evidência anexada ao dossiê do projeto.',
    });
    setDocNome('');
    setDocResumo('');
    setShowNovoDoc(false);
  }

  async function handleDownloadDossie() {
    if (!projetoAtivo || !clienteAtivo || !imovelAtivo) return;
    setExportandoZip(true);
    try {
      const { blob, filename, hashManifesto } = await gerarDossieZIP({
        empresa: empresaAtual,
        cliente: clienteAtivo,
        projeto: projetoAtivo,
        imovel: imovelAtivo,
        responsavel: responsavelAtivo ?? undefined,
        trabalhos: trabalhosAtivos,
        comparativos: comparativosAtivos,
        documentos: documentosAtivos,
        resultadoNBR,
        rossHeidecke,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setUltimoManifesto(hashManifesto);
      registrarAuditoria(
        'exportacao_dossie_zip',
        'projeto',
        `Dossiê ZIP gerado (${filename}) com manifesto SHA-256 ${hashManifesto.slice(0, 12)}...`,
        projetoAtivo.id
      );
    } finally {
      setExportandoZip(false);
    }
  }

  const tabs: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'visao_geral', label: 'Visão geral' },
    { id: 'trabalhos', label: `Trabalhos (${trabalhosAtivos.length})` },
    { id: 'calculos', label: `Cálculos NBR (${comparativosAtivos.length})` },
    { id: 'documentos', label: `Documentos (${documentosAtivos.length})` },
    { id: 'dossie', label: 'Dossiê ZIP' },
  ];

  return (
    <div className="space-y-6">
      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryStat label="Clientes ativos" value={String(clientesEmpresa.length)} />
        <SummaryStat
          label="Projetos da empresa"
          value={String(state.projetos.filter((p) => p.empresa_id === empresaContextoId).length)}
        />
        <SummaryStat
          label="Imóveis em carteira"
          value={String(state.imoveis.filter((i) => i.empresa_id === empresaContextoId).length)}
        />
        <SummaryStat
          label="Honorários em carteira"
          value={formatBRL(
            state.projetos
              .filter((p) => p.empresa_id === empresaContextoId)
              .reduce((acc, p) => acc + p.honorarios_estimados, 0)
          )}
        />
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Clients & Projects Explorer */}
        <section
          aria-label="Lista de projetos"
          className="xl:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Carteira de projetos</h2>
              <button
                type="button"
                onClick={() => setRoute('onboarding')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                + Novo
              </button>
            </div>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar projeto ou cliente..."
                aria-label="Buscar projeto ou cliente"
                className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value as ProjectStatus | 'todos')}
              aria-label="Filtrar projetos por status"
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="todos">Todos os estágios</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {projetosEmpresa.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Nenhum projeto encontrado para este filtro.
              </div>
            ) : (
              projetosEmpresa.map((proj) => {
                const cli = clientesEmpresa.find((c) => c.id === proj.cliente_id);
                const selected = proj.id === projetoAtivo?.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => setProjetoSelecionadoId(proj.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                        {proj.codigo}
                      </span>
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">
                        {STATUS_LABEL[proj.status]}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 line-clamp-1">
                      {proj.titulo}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 truncate">
                      {cli?.nome_razao_social ?? 'Cliente'} · {proj.norma_principal}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Column: Project Central Workspace */}
        <section className="xl:col-span-8 min-w-0 rounded-lg border border-slate-200 bg-white overflow-hidden">
          {!projetoAtivo ? (
            <div className="p-12 text-center space-y-3">
              <FolderOpen className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm text-slate-600">
                Nenhum projeto selecionado para esta empresa.
              </p>
              <button
                type="button"
                onClick={() => setRoute('onboarding')}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Criar primeiro projeto
              </button>
            </div>
          ) : (
            <>
              {/* Project Header & Mandatory Hierarchy Breadcrumb */}
              <div className="p-5 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span className="truncate max-w-[180px]">{empresaAtual.nome}</span>
                  <span aria-hidden="true">→</span>
                  <span className="truncate max-w-[200px]">{clienteAtivo?.nome_razao_social ?? 'Cliente'}</span>
                  <span aria-hidden="true">→</span>
                  <span className="font-mono font-medium text-slate-800">{projetoAtivo.codigo}</span>
                </div>

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                      {projetoAtivo.titulo}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                      {projetoAtivo.objetivo}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Estágio do projeto"
                      value={projetoAtivo.status}
                      onChange={(e) =>
                        atualizarStatusProjeto(projetoAtivo.id, e.target.value as ProjectStatus)
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                    >
                      {Object.entries(STATUS_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setProjetoSelecionadoId(projetoAtivo.id);
                        setRoute('ia');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      Consultar agentes
                    </button>
                  </div>
                </div>

                {/* Workspace Segmented Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto pt-1" role="tablist">
                  {tabs.map((t) => {
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTab(t.id)}
                        className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab Content */}
              <div className="p-5">
                {tab === 'visao_geral' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                      <div className="md:col-span-5 overflow-hidden rounded-md border border-slate-200">
                        <PropertyPhoto
                          src={imovelAtivo?.imagem_url}
                          alt={imovelAtivo?.titulo ?? 'Imóvel avaliando'}
                          className="h-52 md:h-full w-full object-cover"
                        />
                      </div>
                      <div className="md:col-span-7 space-y-4">
                        <div>
                          <div className="text-xs font-medium text-slate-500">
                            Imóvel objeto · {imovelAtivo?.codigo_interno ?? 'N/I'}
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-slate-900">
                            {imovelAtivo?.titulo ?? 'Nenhum imóvel associado'}
                          </h3>
                          <p className="mt-0.5 text-sm text-slate-600">
                            {imovelAtivo
                              ? `${imovelAtivo.endereco}, ${imovelAtivo.bairro} — ${imovelAtivo.cidade}/${imovelAtivo.uf}`
                              : '—'}
                          </p>
                        </div>

                        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs border-t border-slate-100 pt-4">
                          <MetaPair label="Área privativa" value={imovelAtivo ? `${formatNumberBR(imovelAtivo.area_privativa_m2)} m²` : '—'} mono />
                          <MetaPair label="Conservação (Heidecke)" value={imovelAtivo ? `Classe ${imovelAtivo.estado_conservacao} · ${imovelAtivo.idade_aparente_anos} anos` : '—'} />
                          <MetaPair label="Matrícula" value={imovelAtivo?.matricula ?? 'Não informada'} mono />
                          <MetaPair label="Responsável técnico" value={responsavelAtivo?.nome ?? '—'} />
                          <MetaPair label="Prazo de entrega" value={formatDateBR(projetoAtivo.prazo_entrega)} mono />
                          <MetaPair label="Honorários" value={formatBRL(projetoAtivo.honorarios_estimados)} mono />
                        </dl>
                      </div>
                    </div>

                    {/* Deterministic Snapshot */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-200 pt-5">
                      <div>
                        <div className="text-xs text-slate-500">Valor estimado (NBR 14653-2)</div>
                        <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                          {resultadoNBR.valor_total_estimado > 0
                            ? formatBRL(resultadoNBR.valor_total_estimado)
                            : 'Pendente'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          {resultadoNBR.media_homogeneizada > 0
                            ? `${formatBRLFull(resultadoNBR.media_homogeneizada)}/m²`
                            : 'Adicione comparativos'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Grau de Precisão</div>
                        <div className="mt-1 text-xl font-semibold text-slate-900">
                          {resultadoNBR.grau_precisao === 'Nao_Enquadrado'
                            ? 'Não enquadrado'
                            : `Grau ${resultadoNBR.grau_precisao}`}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          Amplitude IC 80%: {formatNumberBR(resultadoNBR.amplitude_ic_80_pct, 1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Grau de Fundamentação</div>
                        <div className="mt-1 text-xl font-semibold text-slate-900">
                          {resultadoNBR.grau_fundamentacao === 'Nao_Enquadrado'
                            ? 'Não enquadrado'
                            : `Grau ${resultadoNBR.grau_fundamentacao}`}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          {resultadoNBR.total_elementos_saneados} dados saneados
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'trabalhos' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Trabalhos técnicos vinculados ao projeto
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowNovoTrabalho((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Novo trabalho
                      </button>
                    </div>

                    {showNovoTrabalho && (
                      <form
                        onSubmit={handleCriarTrabalho}
                        className="rounded-md border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
                      >
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 mb-1">Título *</label>
                          <input
                            required
                            value={trbTitulo}
                            onChange={(e) => setTrbTitulo(e.target.value)}
                            placeholder="Ex.: Vistoria cautelar estrutural"
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                          <select
                            value={trbTipo}
                            onChange={(e) => setTrbTipo(e.target.value as WorkType)}
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          >
                            <option value="avaliacao_nbr14653_2">Avaliação NBR 14653-2</option>
                            <option value="avaliacao_nbr14653_3">Avaliação NBR 14653-3</option>
                            <option value="pesquisa_mercado">Pesquisa de mercado</option>
                            <option value="vistoria_cautelar">Vistoria cautelar</option>
                            <option value="pericia_engenharia">Perícia de engenharia</option>
                            <option value="parecer_tecnico">Parecer técnico</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Prazo</label>
                          <input
                            type="date"
                            value={trbPrazo}
                            onChange={(e) => setTrbPrazo(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNovoTrabalho(false)}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                          >
                            Salvar trabalho
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="text-left font-medium px-4 py-2.5">Atividade</th>
                            <th className="text-left font-medium px-4 py-2.5">Norma</th>
                            <th className="text-left font-medium px-4 py-2.5">Prazo</th>
                            <th className="text-left font-medium px-4 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {trabalhosAtivos.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-slate-500 text-sm">
                                Nenhum trabalho técnico registrado neste projeto.
                              </td>
                            </tr>
                          ) : (
                            trabalhosAtivos.map((trb) => (
                              <tr key={trb.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3">
                                  <div className="font-medium text-slate-900">{trb.titulo}</div>
                                  <div className="text-xs text-slate-500">{trb.descricao}</div>
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                                  {trb.norma_aplicavel}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                  {formatDateBR(trb.prazo)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <select
                                    aria-label={`Status de ${trb.titulo}`}
                                    value={trb.status}
                                    onChange={(e) =>
                                      atualizarStatusTrabalho(
                                        trb.id,
                                        e.target.value as TrabalhoTecnico['status']
                                      )
                                    }
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                                  >
                                    {Object.entries(TRAB_STATUS_LABEL).map(([k, v]) => (
                                      <option key={k} value={k}>
                                        {v}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === 'calculos' && (
                  <div className="space-y-6">
                    {/* Deterministic Metrics Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Calculator className="h-4 w-4 text-blue-700" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-slate-900">
                          Motor determinístico — ABNT NBR 14653-2
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Critério de saneamento amostral"
                          value={criterioSaneamento}
                          onChange={(e) =>
                            setCriterioSaneamento(e.target.value as typeof criterioSaneamento)
                          }
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                        >
                          <option value="chauvenet">Saneamento: Chauvenet</option>
                          <option value="iqr_30">Saneamento: Faixa ±30%</option>
                          <option value="nenhum">Sem saneamento automático</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setShowNovoComp((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Adicionar comparativo
                        </button>
                      </div>
                    </div>

                    {showNovoComp && (
                      <form
                        onSubmit={handleCriarComparativo}
                        className="rounded-md border border-slate-200 bg-slate-50 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3"
                      >
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ID</label>
                          <input
                            value={cmpId}
                            onChange={(e) => setCmpId(e.target.value)}
                            placeholder={`EL-0${comparativosAtivos.length + 1}`}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Fonte</label>
                          <input
                            value={cmpFonte}
                            onChange={(e) => setCmpFonte(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Bairro</label>
                          <input
                            value={cmpBairro}
                            onChange={(e) => setCmpBairro(e.target.value)}
                            placeholder={imovelAtivo?.bairro ?? 'Centro'}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                          <select
                            value={cmpTipo}
                            onChange={(e) => setCmpTipo(e.target.value as 'oferta' | 'transacao')}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                          >
                            <option value="oferta">Oferta</option>
                            <option value="transacao">Transação</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Área (m²) *</label>
                          <input
                            type="number"
                            required
                            min="1"
                            value={cmpArea}
                            onChange={(e) => setCmpArea(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Valor total (R$) *</label>
                          <input
                            type="number"
                            required
                            min="1"
                            value={cmpValor}
                            onChange={(e) => setCmpValor(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Fator oferta</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.5"
                            max="1.2"
                            value={cmpFOferta}
                            onChange={(e) => setCmpFOferta(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>
                        <div className="flex items-end gap-2">
                          <button
                            type="submit"
                            className="flex-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                          >
                            Incluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowNovoComp(false)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                          >
                            Fechar
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Result Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-md border border-slate-200 bg-slate-50 p-4">
                      <div>
                        <div className="text-xs text-slate-500">Valor total estimado</div>
                        <div className="mt-1 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                          {formatBRL(resultadoNBR.valor_total_estimado)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">VU médio homog.</div>
                        <div className="mt-1 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                          {formatBRLFull(resultadoNBR.media_homogeneizada)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">CV / IC 80%</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 font-mono tabular-nums">
                          {formatNumberBR(resultadoNBR.coeficiente_variacao_pct, 1)}% · Amp {formatNumberBR(resultadoNBR.amplitude_ic_80_pct, 1)}%
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          t = {resultadoNBR.t_student_80} (gl={resultadoNBR.graus_liberdade})
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Enquadramento ABNT</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          Prec. {resultadoNBR.grau_precisao.replace('_', ' ')} · Fund. {resultadoNBR.grau_fundamentacao.replace('_', ' ')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {resultadoNBR.total_elementos_saneados}/{resultadoNBR.total_elementos_informados} válidos
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs text-slate-600">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-b border-slate-100 pb-2.5">
                        <div>
                          <span className="text-slate-500">Intervalo de confiança (80%)</span>
                          <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                            {formatBRL(resultadoNBR.valor_total_min_ic)} a {formatBRL(resultadoNBR.valor_total_max_ic)}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">Campo de arbítrio (±15%)</span>
                          <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                            {formatBRL(resultadoNBR.campo_arbitrio_inferior)} a {formatBRL(resultadoNBR.campo_arbitrio_superior)}
                          </div>
                        </div>
                      </div>
                      <p>{resultadoNBR.justificativa_precisao} {resultadoNBR.justificativa_fundamentacao}</p>
                    </div>

                    {/* Comparables Table */}
                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="text-left font-medium px-3 py-2">Ativo</th>
                            <th className="text-left font-medium px-3 py-2">ID / Fonte</th>
                            <th className="text-right font-medium px-3 py-2">Área (m²)</th>
                            <th className="text-right font-medium px-3 py-2">Valor total</th>
                            <th className="text-right font-medium px-3 py-2">F. Comp.</th>
                            <th className="text-right font-medium px-3 py-2">VU Homog.</th>
                            <th className="text-left font-medium px-3 py-2">Saneamento</th>
                            <th className="px-2 py-2"><span className="sr-only">Ações</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {comparativosAtivos.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                                Nenhum elemento comparativo cadastrado. Adicione dados de mercado para calcular.
                              </td>
                            </tr>
                          ) : (
                            comparativosAtivos.map((cmp) => {
                              const proc = resultadoNBR.elementos_processados.find(
                                (p) => p.elemento.id === cmp.id
                              );
                              return (
                                <tr
                                  key={cmp.id}
                                  className={`${
                                    !cmp.ativo || proc?.excluido_saneamento
                                      ? 'bg-slate-50 text-slate-400'
                                      : 'hover:bg-slate-50 text-slate-800'
                                  }`}
                                >
                                  <td className="px-3 py-2.5">
                                    <input
                                      type="checkbox"
                                      checked={cmp.ativo}
                                      aria-label={`Incluir ${cmp.identificador} no cálculo`}
                                      onChange={() => alternarAtivoComparativo(cmp.id)}
                                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                                    />
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-mono font-medium">{cmp.identificador}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {cmp.fonte} · {cmp.endereco_bairro}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                    {formatNumberBR(cmp.area_m2, 1)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                    {formatBRL(cmp.valor_total)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                    {proc ? proc.fator_composto.toFixed(4) : '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium">
                                    {proc ? formatBRLFull(proc.valor_unitario_homogeneizado) : '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-[11px]">
                                    {!cmp.ativo
                                      ? 'Desabilitado'
                                      : proc?.excluido_saneamento
                                      ? `Excluído (z=${proc.z_score.toFixed(2)})`
                                      : 'Válido'}
                                  </td>
                                  <td className="px-2 py-2.5 text-right">
                                    <button
                                      type="button"
                                      aria-label={`Remover ${cmp.identificador}`}
                                      onClick={() => removerComparativo(cmp.id)}
                                      className="p-1 text-slate-400 hover:text-red-700 rounded"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Ross-Heidecke Depreciation Section */}
                    {imovelAtivo && rossHeidecke && (
                      <div className="border-t border-slate-200 pt-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h4 className="text-sm font-semibold text-slate-900">
                            Custo de reprodução depreciado (Ross-Heidecke)
                          </h4>
                          <label className="flex items-center gap-2 text-xs text-slate-600">
                            Valor de novo (R$):
                            <input
                              type="number"
                              value={valorNovoReprod}
                              onChange={(e) => setValorNovoReprod(e.target.value)}
                              className="w-36 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono tabular-nums text-slate-900"
                            />
                          </label>
                        </div>
                        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                          <MetaPair label="Idade / Vida útil" value={`${imovelAtivo.idade_aparente_anos} / ${imovelAtivo.vida_util_anos} anos`} mono />
                          <MetaPair label="Conservação (Heidecke)" value={`Classe ${imovelAtivo.estado_conservacao} (c=${rossHeidecke.coeficiente_heidecke.toFixed(4)})`} mono />
                          <MetaPair label="Fator k / Depreciação" value={`${rossHeidecke.fator_k_depreciacao.toFixed(4)} (${rossHeidecke.depreciacao_percentual.toFixed(1)}%)`} mono />
                          <MetaPair label="Valor depreciado" value={formatBRL(rossHeidecke.valor_depreciado)} mono />
                        </dl>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'documentos' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Acervo documental e evidências do projeto
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowNovoDoc((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Registrar documento
                      </button>
                    </div>

                    {showNovoDoc && (
                      <form
                        onSubmit={handleCriarDoc}
                        className="rounded-md border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
                      >
                        <input
                          required
                          value={docNome}
                          onChange={(e) => setDocNome(e.target.value)}
                          placeholder="Nome do arquivo (ex.: Vistoria_Sala.pdf)"
                          className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                        <select
                          value={docCat}
                          onChange={(e) => setDocCat(e.target.value as typeof docCat)}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        >
                          <option value="matricula">Matrícula / IPTU</option>
                          <option value="vistoria">Vistoria</option>
                          <option value="evidencia_fotografica">Evidência fotográfica</option>
                          <option value="art_rrt">ART / RRT</option>
                          <option value="laudo_final">Laudo final</option>
                        </select>
                        <input
                          value={docResumo}
                          onChange={(e) => setDocResumo(e.target.value)}
                          placeholder="Resumo ou observação técnica"
                          className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                        <button
                          type="submit"
                          className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                        >
                          Salvar evidência
                        </button>
                      </form>
                    )}

                    <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                      {documentosAtivos.map((doc) => (
                        <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                          <div className="flex items-start gap-3 min-w-0">
                            <FileText className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <div className="font-mono text-xs font-medium text-slate-900 truncate">
                                {doc.nome}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {doc.categoria.replace('_', ' ')} · v{doc.versao} · {doc.tamanho_kb} KB · {formatDateBR(doc.criado_em)}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            SHA-256: {doc.hash_sha256.slice(0, 12)}…
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {tab === 'dossie' && (
                  <div className="space-y-5">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Exportação do laudo técnico e dossiê ZIP auditável
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                        O pacote ZIP reúne o laudo técnico em HTML imprimível, planilha CSV da pesquisa de mercado, memória de cálculo JSON determinística, inventário documental e manifesto SHA-256.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-t border-b border-slate-200 py-4">
                      <div className="flex items-center gap-2 text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        01_laudo_tecnico.html (imprimível em PDF)
                      </div>
                      <div className="flex items-center gap-2 text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        02_memoria_calculo/pesquisa_comparativos.csv
                      </div>
                      <div className="flex items-center gap-2 text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        02_memoria_calculo/memoria_calculo_nbr14653.json
                      </div>
                      <div className="flex items-center gap-2 text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        manifesto_sha256.json ({documentosAtivos.length} evidências)
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={handleDownloadDossie}
                        disabled={exportandoZip}
                        className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        {exportandoZip ? 'Empacotando dossiê...' : 'Baixar dossiê completo (.ZIP)'}
                      </button>
                      {ultimoManifesto && (
                        <span className="text-xs text-emerald-800 font-mono tabular-nums">
                          Último manifesto SHA-256: {ultimoManifesto.slice(0, 16)}…
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums truncate">
        {value}
      </div>
    </div>
  );
}

function MetaPair({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className={`mt-0.5 font-medium text-slate-900 ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
