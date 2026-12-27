import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Bot,
  Briefcase,
  Compass,
  GraduationCap,
  Menu,
  ShieldCheck,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useApp, type AppRoute } from '../state/AppContext';
import type { UserRole } from '../types/domain';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof Briefcase;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'operacao', label: 'Operação', icon: Briefcase },
  { id: 'conhecimento', label: 'Conhecimento', icon: BookOpen },
  { id: 'ia', label: 'Inteligência Artificial', icon: Bot },
  { id: 'administracao', label: 'Administração', icon: ShieldCheck },
  { id: 'academia', label: 'Academia', icon: GraduationCap },
];

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  empresa_admin: 'Admin da Empresa',
  engenheiro_avaliador: 'Eng. Avaliador',
  perito: 'Perito',
  analista_mercado: 'Analista de Mercado',
  visualizador: 'Visualizador',
};

const ROUTE_TITLES: Record<AppRoute, string> = {
  operacao: 'Operação',
  conhecimento: 'Base de Conhecimento',
  ia: 'Inteligência Artificial e Agentes',
  administracao: 'Administração e Governança',
  academia: 'Academia Técnica',
  onboarding: 'Onboarding de Nova Operação',
};

export function AppShell({ children }: { children: ReactNode }) {
  const {
    route,
    setRoute,
    state,
    usuarioAtual,
    empresaAtual,
    alternarRoleDemo,
    alternarEmpresaAtiva,
    encerrarSessaoSuporte,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sessaoSuporte = state.sessaoSuporteAtiva;

  function navigateTo(next: AppRoute) {
    setRoute(next);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      {/* Brand Zone */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('operacao')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded bg-blue-600 text-white text-xs font-bold tracking-tight">
            LI
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap">
            LaudoImob
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu de navegação"
          className="lg:hidden rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => navigateTo('onboarding')}
            aria-current={route === 'onboarding' ? 'page' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
              route === 'onboarding'
                ? 'bg-blue-600 text-white'
                : 'text-blue-300 hover:bg-slate-900 hover:text-blue-200'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Nova Operação</span>
          </button>
        </div>
      </nav>

      {/* Tenant & Account Context */}
      <div className="border-t border-slate-800/80 p-4 space-y-3 shrink-0">
        {usuarioAtual.role === 'super_admin' && !sessaoSuporte?.ativa && (
          <div>
            <label htmlFor="empresa-select" className="block text-[11px] font-medium text-slate-400 mb-1">
              Empresa em contexto
            </label>
            <select
              id="empresa-select"
              value={empresaAtual.id}
              onChange={(e) => alternarEmpresaAtiva(e.target.value)}
              className="w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {state.empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nome}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="role-select" className="block text-[11px] font-medium text-slate-400 mb-1">
            Nível de acesso ativo
          </label>
          <select
            id="role-select"
            value={usuarioAtual.role}
            onChange={(e) => alternarRoleDemo(e.target.value as UserRole)}
            className="w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <option value="super_admin">Super Admin (Global)</option>
            <option value="empresa_admin">Admin da Empresa</option>
            <option value="perito">Perito / Engenheiro</option>
          </select>
        </div>

        <div className="pt-2 border-t border-slate-800/70">
          <div className="text-xs font-medium text-white truncate">{usuarioAtual.nome}</div>
          <div className="text-[11px] text-slate-400 truncate mt-0.5">
            {ROLE_LABELS[usuarioAtual.role]} · {empresaAtual.cidade}/{empresaAtual.uf}
          </div>
          {!state.supabaseConectado && (
            <div className="text-[11px] text-amber-200/85 mt-1.5 leading-snug">
              Base demo local · Supabase feokrnmcqfgumlhqdaov pronto via .env
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Audited Support Session Banner */}
        {sessaoSuporte?.ativa && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border-b border-amber-300 px-4 lg:px-6 py-2.5 text-amber-950 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Sessão de suporte temporária e auditada em <strong>{sessaoSuporte.empresa_alvo_nome}</strong> — Motivo: {sessaoSuporte.motivo}
              </span>
            </div>
            <button
              type="button"
              onClick={encerrarSessaoSuporte}
              className="shrink-0 rounded bg-amber-900 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              Encerrar suporte
            </button>
          </div>
        )}

        {/* Slim Contextual Header (Breadcrumb + 1 Action, NOT primary nav) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="lg:hidden rounded-md p-2 text-slate-700 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 truncate max-w-[220px]">
                {empresaAtual.nome}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {ROUTE_TITLES[route]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {route !== 'onboarding' && (
              <button
                type="button"
                onClick={() => setRoute('onboarding')}
                className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Iniciar onboarding
              </button>
            )}
          </div>
        </header>

        {/* Active Domain Viewport */}
        <main className="flex-1 min-w-0 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
