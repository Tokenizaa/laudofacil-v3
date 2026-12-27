import { useMemo, useState } from 'react';
import { Building2, KeyRound, MailPlus, RotateCcw, Shield, Users } from 'lucide-react';
import { useApp } from '../../shared/state/AppContext';
import type { Empresa, UserRole } from '../../shared/types/domain';
import { formatDateBR } from '../../shared/utils/format';

type AdminTab = 'empresas' | 'equipe' | 'auditoria' | 'integracoes';

export function AdministracaoView() {
  const {
    state,
    usuarioAtual,
    empresaAtual,
    empresaContextoId,
    health,
    iniciarSessaoSuporte,
    encerrarSessaoSuporte,
    criarConvite,
    atualizarStatusEmpresa,
    resetarDadosDemo,
  } = useApp();

  const isSuperAdmin = usuarioAtual.role === 'super_admin';
  const [tab, setTab] = useState<AdminTab>(isSuperAdmin ? 'empresas' : 'equipe');

  // Support session modal state
  const [suporteEmpresaId, setSuporteEmpresaId] = useState<string | null>(null);
  const [motivoSuporte, setMotivoSuporte] = useState('');

  // Invite form state
  const [conviteEmail, setConviteEmail] = useState('');
  const [conviteRole, setConviteRole] = useState<UserRole>('engenheiro_avaliador');

  const usuariosEmpresa = useMemo(
    () =>
      isSuperAdmin && !state.sessaoSuporteAtiva?.ativa
        ? state.usuarios
        : state.usuarios.filter((u) => u.empresa_id === empresaContextoId),
    [state.usuarios, empresaContextoId, isSuperAdmin, state.sessaoSuporteAtiva]
  );

  const convitesEmpresa = useMemo(
    () => state.convites.filter((c) => c.empresa_id === empresaContextoId),
    [state.convites, empresaContextoId]
  );

  const logsVisiveis = useMemo(
    () =>
      isSuperAdmin && !state.sessaoSuporteAtiva?.ativa
        ? state.auditLogs
        : state.auditLogs.filter((l) => l.empresa_id === empresaContextoId),
    [state.auditLogs, empresaContextoId, isSuperAdmin, state.sessaoSuporteAtiva]
  );

  function handleConfirmarSuporte(e: React.FormEvent) {
    e.preventDefault();
    if (!suporteEmpresaId || !motivoSuporte.trim()) return;
    iniciarSessaoSuporte(suporteEmpresaId, motivoSuporte.trim());
    setSuporteEmpresaId(null);
    setMotivoSuporte('');
  }

  function handleCriarConvite(e: React.FormEvent) {
    e.preventDefault();
    if (!conviteEmail.trim()) return;
    criarConvite(conviteEmail.trim(), conviteRole);
    setConviteEmail('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            {isSuperAdmin ? 'Administração global da plataforma' : `Gestão organizacional — ${empresaAtual.nome}`}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Isolamento multi-tenant ativo · Registro de auditoria imutável · Sessões de suporte temporárias
          </p>
        </div>
        <button
          type="button"
          onClick={resetarDadosDemo}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Restaurar base demo
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1 w-fit">
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('empresas')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'empresas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Empresas ({state.empresas.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('equipe')}
          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
            tab === 'equipe' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Equipe e convites
        </button>
        <button
          type="button"
          onClick={() => setTab('auditoria')}
          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
            tab === 'auditoria' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
          Auditoria ({logsVisiveis.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('integracoes')}
          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
            tab === 'integracoes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          Banco e integrações
        </button>
      </div>

      {tab === 'empresas' && isSuperAdmin && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Empresa</th>
                <th className="text-left font-medium px-4 py-2.5">Plano</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                <th className="text-right font-medium px-4 py-2.5">Projetos</th>
                <th className="text-right font-medium px-4 py-2.5">Suporte auditado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.empresas.map((emp) => {
                const countProj = state.projetos.filter((p) => p.empresa_id === emp.id).length;
                const emSuporte =
                  state.sessaoSuporteAtiva?.ativa &&
                  state.sessaoSuporteAtiva.empresa_alvo_id === emp.id;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{emp.nome}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {emp.cnpj} · {emp.cidade}/{emp.uf}
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700">{emp.plano}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Status da empresa ${emp.nome}`}
                        value={emp.status}
                        onChange={(e) =>
                          atualizarStatusEmpresa(emp.id, e.target.value as Empresa['status'])
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        <option value="ativa">Ativa</option>
                        <option value="trial">Trial</option>
                        <option value="suspensa">Suspensa</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {countProj}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {emSuporte ? (
                        <button
                          type="button"
                          onClick={encerrarSessaoSuporte}
                          className="rounded bg-amber-800 px-3 py-1 text-xs font-medium text-white hover:bg-amber-900"
                        >
                          Encerrar sessão
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSuporteEmpresaId(emp.id)}
                          className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          Iniciar suporte
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'equipe' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Colaborador</th>
                  <th className="text-left font-medium px-4 py-2.5">Função / RBAC</th>
                  <th className="text-left font-medium px-4 py-2.5">Registro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuariosEmpresa.map((usr) => (
                  <tr key={usr.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{usr.nome}</div>
                      <div className="text-slate-500">{usr.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{usr.role.replace('_', ' ')}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {usr.registro_profissional ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <MailPlus className="h-4 w-4 text-blue-700" aria-hidden="true" />
              Emitir convite vinculado à empresa
            </h3>
            <form onSubmit={handleCriarConvite} className="space-y-3">
              <input
                type="email"
                required
                value={conviteEmail}
                onChange={(e) => setConviteEmail(e.target.value)}
                placeholder="engenheiro@empresa.com.br"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={conviteRole}
                onChange={(e) => setConviteRole(e.target.value as UserRole)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="engenheiro_avaliador">Engenheiro Avaliador</option>
                <option value="perito">Perito</option>
                <option value="analista_mercado">Analista de Mercado</option>
                <option value="empresa_admin">Administrador da Empresa</option>
              </select>
              <button
                type="submit"
                className="w-full rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Enviar convite
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-medium text-slate-500">
                Convites pendentes ({convitesEmpresa.length})
              </div>
              {convitesEmpresa.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-b-0">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{inv.email}</div>
                    <div className="text-slate-500">{inv.role} · expira {formatDateBR(inv.expira_em)}</div>
                  </div>
                  <span className="text-slate-600 shrink-0">{inv.status}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'auditoria' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Data</th>
                <th className="text-left font-medium px-4 py-2.5">Usuário</th>
                <th className="text-left font-medium px-4 py-2.5">Ação</th>
                <th className="text-left font-medium px-4 py-2.5">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logsVisiveis.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateBR(log.criado_em)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{log.usuario_nome}</div>
                    <div className="text-[11px] text-slate-500">{log.role}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-800 whitespace-nowrap">
                    {log.acao}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {log.detalhes}
                    {log.suporte_session_id && (
                      <span className="ml-2 text-amber-800 font-medium">[Sessão de suporte]</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'integracoes' && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Preservação do banco Supabase e provedores de IA
            </h3>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl">
              As credenciais são lidas exclusivamente por variáveis de ambiente no servidor (.env). Nunca são expostas no navegador ou solicitadas em formulários.
            </p>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-slate-200 pt-4">
            <ConfigRow
              label="Projeto Supabase preservado"
              value={`LaudoFacil (${health?.supabase_project_id ?? 'feokrnmcqfgumlhqdaov'})`}
            />
            <ConfigRow
              label="Conexão Supabase de produção"
              value={health?.supabase_configured ? 'Configurada via servidor' : 'Aguardando variáveis SUPABASE_URL / SERVICE_ROLE_KEY'}
            />
            <ConfigRow
              label="NVIDIA NIM (prioritário)"
              value={health?.nvidia_nim_configured ? 'Configurada (Nemotron)' : 'Aguardando NVIDIA_API_KEY (fallback ativo)'}
            />
            <ConfigRow
              label="Gemini Interactions API (fallback)"
              value={health?.gemini_fallback_configured ? 'Ativo no servidor (gemini-helium)' : 'Não configurado'}
            />
            <ConfigRow
              label="Migration SQL incremental"
              value="supabase/migrations/0001_laudoimob_compat_schema.sql"
            />
            <ConfigRow
              label="Extrator público de imóveis"
              value={health?.extrator_producao_configured ? 'Endpoint serverless ativo' : 'Aguardando IMOVEL_EXTRACTOR_URL'}
            />
          </dl>
        </div>
      )}

      {/* Support Session Modal */}
      {suporteEmpresaId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleConfirmarSuporte}
            className="w-full max-w-md rounded-lg bg-white border border-slate-200 p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Iniciar sessão de suporte auditada
            </h3>
            <p className="text-xs text-slate-600">
              O acesso será temporário (30 minutos), restrito à empresa selecionada e registrado permanentemente no log de auditoria.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motivo do atendimento *
              </label>
              <textarea
                required
                rows={3}
                value={motivoSuporte}
                onChange={(e) => setMotivoSuporte(e.target.value)}
                placeholder="Ex.: Apoio na conferência do enquadramento NBR 14653-2 do chamado #412."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuporteEmpresaId(null)}
                className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-md bg-amber-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-900"
              >
                Confirmar e registrar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-100 pb-2.5">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-xs font-medium text-slate-900 break-words">{value}</dd>
    </div>
  );
}
