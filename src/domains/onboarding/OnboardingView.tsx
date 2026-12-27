import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FilePlus2, Sparkles } from 'lucide-react';
import { useApp } from '../../shared/state/AppContext';
import { IMAGEM_RESIDENCIAL } from '../../shared/data/seedData';
import type { PropertyType } from '../../shared/types/domain';
import { formatBRL } from '../../shared/utils/format';

const STEPS = [
  { id: 1, label: 'Empresa' },
  { id: 2, label: 'Responsável' },
  { id: 3, label: 'Cliente' },
  { id: 4, label: 'Imóvel' },
  { id: 5, label: 'Operação' },
  { id: 6, label: 'Documentos' },
  { id: 7, label: 'Revisão' },
];

export function OnboardingView() {
  const { state, empresaAtual, concluirOnboarding, setRoute } = useApp();
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [usarEmpresaExistente, setUsarEmpresaExistente] = useState(true);

  // 1. Empresa
  const [empNome, setEmpNome] = useState(empresaAtual.nome);
  const [empCnpj, setEmpCnpj] = useState(empresaAtual.cnpj);
  const [empCrea, setEmpCrea] = useState(empresaAtual.crea_empresa ?? '');
  const [empEmail, setEmpEmail] = useState(empresaAtual.email_contato);
  const [empCidade, setEmpCidade] = useState(empresaAtual.cidade);
  const [empUf, setEmpUf] = useState(empresaAtual.uf);

  // 2. Responsável
  const [respNome, setRespNome] = useState('');
  const [respEmail, setRespEmail] = useState('');
  const [respCargo, setRespCargo] = useState('Engenheiro Avaliador');
  const [respCrea, setRespCrea] = useState('');

  // 3. Cliente
  const [cliTipo, setCliTipo] = useState<'pessoa_juridica' | 'pessoa_fisica'>('pessoa_juridica');
  const [cliNome, setCliNome] = useState('');
  const [cliDoc, setCliDoc] = useState('');
  const [cliContato, setCliContato] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliTel, setCliTel] = useState('');
  const [cliCidade, setCliCidade] = useState('São Paulo');
  const [cliUf, setCliUf] = useState('SP');

  // 4. Imóvel
  const [imvTitulo, setImvTitulo] = useState('');
  const [imvTipologia, setImvTipologia] = useState<PropertyType>('apartamento');
  const [imvEndereco, setImvEndereco] = useState('');
  const [imvBairro, setImvBairro] = useState('');
  const [imvCidade, setImvCidade] = useState('São Paulo');
  const [imvUf, setImvUf] = useState('SP');
  const [imvAreaPriv, setImvAreaPriv] = useState('145');
  const [imvAreaTerr, setImvAreaTerr] = useState('1200');
  const [imvIdade, setImvIdade] = useState('10');
  const [imvConservacao, setImvConservacao] = useState<'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H'>('B');
  const [imvMatricula, setImvMatricula] = useState('');

  // 5. Operação (Projeto)
  const [projTitulo, setProjTitulo] = useState('');
  const [projObjetivo, setProjObjetivo] = useState('');
  const [projNorma, setProjNorma] = useState<'ABNT NBR 14653-2' | 'ABNT NBR 14653-3'>('ABNT NBR 14653-2');
  const [projPrazo, setProjPrazo] = useState('2027-01-30');
  const [projHonorarios, setProjHonorarios] = useState('12500');

  // 6. Documentos
  const [docList, setDocList] = useState<string[]>([
    'Matricula_Atualizada.pdf',
    'Espelho_IPTU_2026.pdf',
  ]);
  const [novoDocNome, setNovoDocNome] = useState('');

  function preencherDemonstracao() {
    setError('');
    setUsarEmpresaExistente(true);
    setEmpNome('Atlântico Avaliações Técnicas (Fictício)');
    setEmpCnpj('27.456.890/0001-45');
    setEmpCrea('CREA-SP 3102944-PJ');
    setEmpEmail('contato@atlantico-demo.com.br');
    setEmpCidade('São Paulo');
    setEmpUf('SP');

    setRespNome('Eng. Beatriz Nogueira (Fictício)');
    setRespEmail('beatriz@vertice-demo.com.br');
    setRespCargo('Engenheira Avaliadora Pleno');
    setRespCrea('CREA-SP 5069876543');

    setCliTipo('pessoa_juridica');
    setCliNome('Construtora Nova Era Ltda (Fictício)');
    setCliDoc('41.222.333/0001-99');
    setCliContato('Gustavo Ribeiro');
    setCliEmail('juridico@novaera-demo.com.br');
    setCliTel('(11) 3011-7788');
    setCliCidade('Campinas');
    setCliUf('SP');

    setImvTitulo('Apartamento Tipo — Condomínio Parque Cambuí (Fictício)');
    setImvTipologia('apartamento');
    setImvEndereco('Rua Coronel Quirino, 840 — Apt. 71');
    setImvBairro('Cambuí');
    setImvCidade('Campinas');
    setImvUf('SP');
    setImvAreaPriv('168');
    setImvAreaTerr('1600');
    setImvIdade('9');
    setImvConservacao('B');
    setImvMatricula('112.408');

    setProjTitulo('Avaliação para Garantia Real — Cambuí 840');
    setProjObjetivo('Determinação do valor de mercado urbano pelo método comparativo direto com tratamento por fatores.');
    setProjNorma('ABNT NBR 14653-2');
    setProjPrazo('2027-02-15');
    setProjHonorarios('11800');

    setDocList([
      'Matricula_112408_3RI_Campinas.pdf',
      'Espelho_IPTU_2026_Cambui.pdf',
      'Fotos_Vistoria_Fachada_Demo.jpg',
    ]);
  }

  function validateStep(current: number): boolean {
    setError('');
    if (current === 1 && !usarEmpresaExistente) {
      if (!empNome.trim() || !empCnpj.trim() || !empEmail.trim()) {
        setError('Preencha nome, CNPJ e e-mail da empresa para continuar.');
        return false;
      }
    }
    if (current === 2) {
      if (!respNome.trim() || !respEmail.trim()) {
        setError('Informe nome e e-mail do responsável técnico.');
        return false;
      }
    }
    if (current === 3) {
      if (!cliNome.trim() || !cliDoc.trim()) {
        setError('Informe o nome/razão social e CPF/CNPJ do cliente.');
        return false;
      }
    }
    if (current === 4) {
      if (!imvTitulo.trim() || !imvEndereco.trim() || Number(imvAreaPriv) <= 0) {
        setError('Informe título, endereço e área privativa positiva do imóvel.');
        return false;
      }
    }
    if (current === 5) {
      if (!projTitulo.trim() || !projObjetivo.trim()) {
        setError('Informe título e objetivo técnico do projeto.');
        return false;
      }
    }
    return true;
  }

  function avancar() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(7, s + 1));
  }

  function adicionarDoc() {
    if (!novoDocNome.trim()) return;
    setDocList((prev) => [...prev, novoDocNome.trim()]);
    setNovoDocNome('');
  }

  function finalizar() {
    for (let s = 1; s <= 5; s++) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }

    concluirOnboarding({
      usarEmpresaExistenteId: usarEmpresaExistente ? empresaAtual.id : undefined,
      empresa: {
        nome: empNome.trim(),
        cnpj: empCnpj.trim(),
        crea_empresa: empCrea.trim() || undefined,
        email_contato: empEmail.trim(),
        cidade: empCidade.trim(),
        uf: empUf.trim().toUpperCase(),
        plano: 'profissional',
        status: 'ativa',
        limite_usuarios: 15,
        limite_projetos_mes: 60,
      },
      responsavel: {
        nome: respNome.trim(),
        email: respEmail.trim(),
        cargo: respCargo.trim(),
        registro_profissional: respCrea.trim() || undefined,
        role: 'engenheiro_avaliador',
      },
      cliente: {
        tipo: cliTipo,
        nome_razao_social: cliNome.trim(),
        documento: cliDoc.trim(),
        contato_nome: cliContato.trim() || cliNome.trim(),
        email: cliEmail.trim() || 'contato@cliente-demo.com.br',
        telefone: cliTel.trim() || '(11) 0000-0000',
        cidade: cliCidade.trim(),
        uf: cliUf.trim().toUpperCase(),
      },
      imovel: {
        codigo_interno: `IMV-${String(state.imoveis.length + 101)}`,
        titulo: imvTitulo.trim(),
        tipologia: imvTipologia,
        finalidade: 'garantia_bancaria',
        endereco: imvEndereco.trim(),
        bairro: imvBairro.trim() || 'Centro',
        cidade: imvCidade.trim(),
        uf: imvUf.trim().toUpperCase(),
        area_privativa_m2: Number(imvAreaPriv),
        area_terreno_m2: Number(imvAreaTerr) || 0,
        idade_aparente_anos: Number(imvIdade) || 0,
        vida_util_anos: 60,
        estado_conservacao: imvConservacao,
        padrao_construtivo: 'alto',
        matricula: imvMatricula.trim() || undefined,
        imagem_url: IMAGEM_RESIDENCIAL,
      },
      projeto: {
        titulo: projTitulo.trim(),
        objetivo: projObjetivo.trim(),
        norma_principal: projNorma,
        prazo_entrega: projPrazo,
        honorarios_estimados: Number(projHonorarios) || 0,
      },
      documentosNomes: docList,
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Fluxo guiado de nova operação
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Estrutura hierárquica obrigatória: Empresa → Cliente → Projeto → Imóvel → Documentos.
          </p>
        </div>
        <button
          type="button"
          onClick={preencherDemonstracao}
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          Preencher com dados fictícios
        </button>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2" aria-label="Etapas do onboarding">
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setStep(s.id)}
                className={`w-full flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : done
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono tabular-nums text-[11px]">{done ? '✓' : s.id}</span>
                <span className="truncate">{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Form Panel */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-semibold text-slate-900">
            {step}. {STEPS[step - 1].label}
          </h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">Etapa {step} de 7</span>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={usarEmpresaExistente}
                onChange={(e) => setUsarEmpresaExistente(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              Vincular operação à empresa ativa ({empresaAtual.nome})
            </label>
            {!usarEmpresaExistente && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Field label="Razão social / Nome *" value={empNome} onChange={setEmpNome} />
                <Field label="CNPJ *" value={empCnpj} onChange={setEmpCnpj} />
                <Field label="CREA Pessoa Jurídica" value={empCrea} onChange={setEmpCrea} />
                <Field label="E-mail institucional *" type="email" value={empEmail} onChange={setEmpEmail} />
                <Field label="Cidade" value={empCidade} onChange={setEmpCidade} />
                <Field label="UF" value={empUf} onChange={setEmpUf} />
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nome completo *" value={respNome} onChange={setRespNome} placeholder="Ex.: Eng. Maria Silva" />
            <Field label="E-mail profissional *" type="email" value={respEmail} onChange={setRespEmail} placeholder="maria@empresa.com.br" />
            <Field label="Cargo / Função" value={respCargo} onChange={setRespCargo} />
            <Field label="Registro CREA / CAU" value={respCrea} onChange={setRespCrea} placeholder="CREA-SP 5060000000" />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCliTipo('pessoa_juridica')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
                  cliTipo === 'pessoa_juridica'
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Pessoa Jurídica
              </button>
              <button
                type="button"
                onClick={() => setCliTipo('pessoa_fisica')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
                  cliTipo === 'pessoa_fisica'
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Pessoa Física
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Nome / Razão social *" value={cliNome} onChange={setCliNome} placeholder="Ex.: Banco Horizonte S.A." />
              <Field label={cliTipo === 'pessoa_juridica' ? 'CNPJ *' : 'CPF *'} value={cliDoc} onChange={setCliDoc} />
              <Field label="Pessoa de contato" value={cliContato} onChange={setCliContato} />
              <Field label="E-mail do cliente" type="email" value={cliEmail} onChange={setCliEmail} />
              <Field label="Telefone" value={cliTel} onChange={setCliTel} />
              <Field label="Cidade" value={cliCidade} onChange={setCliCidade} />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Identificação do imóvel *" value={imvTitulo} onChange={setImvTitulo} placeholder="Ex.: Apt. 71 Ed. Cambuí" />
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipologia</label>
              <select
                value={imvTipologia}
                onChange={(e) => setImvTipologia(e.target.value as PropertyType)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="apartamento">Apartamento</option>
                <option value="casa">Casa</option>
                <option value="escritorio_corporativo">Escritório Corporativo</option>
                <option value="galpao_logistico">Galpão Logístico</option>
                <option value="terreno_urbano">Terreno Urbano</option>
                <option value="imovel_rural">Imóvel Rural</option>
              </select>
            </div>
            <Field label="Endereço *" value={imvEndereco} onChange={setImvEndereco} />
            <Field label="Bairro" value={imvBairro} onChange={setImvBairro} />
            <Field label="Cidade" value={imvCidade} onChange={setImvCidade} />
            <Field label="Área privativa (m²) *" type="number" value={imvAreaPriv} onChange={setImvAreaPriv} />
            <Field label="Idade aparente (anos)" type="number" value={imvIdade} onChange={setImvIdade} />
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Conservação (Heidecke)</label>
              <select
                value={imvConservacao}
                onChange={(e) => setImvConservacao(e.target.value as typeof imvConservacao)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="A">A — Novo</option>
                <option value="B">B — Entre novo e regular</option>
                <option value="C">C — Regular</option>
                <option value="D">D — Entre regular e reparos simples</option>
                <option value="E">E — Reparos simples</option>
                <option value="F">F — Entre simples e importantes</option>
                <option value="G">G — Reparos importantes</option>
                <option value="H">H — Sem valor / demolição</option>
              </select>
            </div>
            <Field label="Matrícula (opcional)" value={imvMatricula} onChange={setImvMatricula} />
          </div>
        )}

        {step === 5 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Field label="Título do projeto *" value={projTitulo} onChange={setProjTitulo} placeholder="Ex.: Avaliação para garantia bancária" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Objetivo técnico *</label>
              <textarea
                rows={3}
                value={projObjetivo}
                onChange={(e) => setProjObjetivo(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                placeholder="Descreva a finalidade da avaliação ou perícia..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Norma principal</label>
              <select
                value={projNorma}
                onChange={(e) => setProjNorma(e.target.value as typeof projNorma)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="ABNT NBR 14653-2">ABNT NBR 14653-2 (Imóveis Urbanos)</option>
                <option value="ABNT NBR 14653-3">ABNT NBR 14653-3 (Imóveis Rurais)</option>
              </select>
            </div>
            <Field label="Prazo de entrega" type="date" value={projPrazo} onChange={setProjPrazo} />
            <Field label="Honorários estimados (BRL)" type="number" value={projHonorarios} onChange={setProjHonorarios} />
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Liste os documentos iniciais vinculados a este projeto. Eles serão registrados no inventário com identificador de integridade.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={novoDocNome}
                onChange={(e) => setNovoDocNome(e.target.value)}
                placeholder="Ex.: Planta_Baixa_Aprovada.pdf"
                className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <button
                type="button"
                onClick={adicionarDoc}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar
              </button>
            </div>
            <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {docList.map((doc, i) => (
                <li key={`${doc}-${i}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span className="font-mono text-xs text-slate-800 truncate">{doc}</span>
                  <button
                    type="button"
                    onClick={() => setDocList((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-xs text-red-700 hover:underline whitespace-nowrap"
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4 text-sm">
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              Aviso: Os registros preenchidos neste fluxo são salvos no ambiente atual e marcados como dados de demonstração até que o Supabase de produção seja conectado.
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <ReviewItem label="1. Empresa" value={usarEmpresaExistente ? empresaAtual.nome : empNome || '—'} />
              <ReviewItem label="2. Responsável" value={respNome || '—'} />
              <ReviewItem label="3. Cliente" value={`${cliNome || '—'} · ${cliDoc || '—'}`} />
              <ReviewItem label="4. Imóvel" value={`${imvTitulo || '—'} (${imvAreaPriv} m²)`} />
              <ReviewItem label="5. Projeto" value={`${projTitulo || '—'} · ${projNorma}`} />
              <ReviewItem label="Honorários" value={formatBRL(Number(projHonorarios) || 0)} />
              <ReviewItem label="6. Documentos" value={`${docList.length} arquivo(s) registrado(s)`} />
            </dl>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => (step === 1 ? setRoute('operacao') : setStep((s) => s - 1))}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {step === 1 ? 'Cancelar' : 'Voltar'}
          </button>

          {step < 7 ? (
            <button
              type="button"
              onClick={avancar}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Continuar
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={finalizar}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Confirmar e criar operação
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      />
    </div>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-100 pb-2">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}
