import { useState } from 'react';
import { CheckCircle2, GraduationCap } from 'lucide-react';
import { ACADEMIA_MODULOS } from '../../shared/data/seedData';
import { useApp } from '../../shared/state/AppContext';

export function AcademiaView() {
  const { state, concluirModuloAcademia } = useApp();
  const [moduloId, setModuloId] = useState(ACADEMIA_MODULOS[0].id);
  const [respostas, setRespostas] = useState<Record<string, number>>({});
  const [resultadoMsg, setResultadoMsg] = useState<string | null>(null);

  const moduloAtivo = ACADEMIA_MODULOS.find((m) => m.id === moduloId) ?? ACADEMIA_MODULOS[0];
  const progresso = state.academiaProgresso[moduloAtivo.id];

  function corrigirQuiz() {
    let acertos = 0;
    for (const q of moduloAtivo.quiz) {
      if (respostas[q.id] === q.correta_idx) acertos += 1;
    }
    const nota = Math.round((acertos / moduloAtivo.quiz.length) * 100);
    concluirModuloAcademia(moduloAtivo.id, nota);
    setResultadoMsg(
      nota >= 70
        ? `Aprovado com ${nota}% (${acertos}/${moduloAtivo.quiz.length} acertos). Progresso salvo.`
        : `Nota ${nota}% (${acertos}/${moduloAtivo.quiz.length}). Revise os tópicos e tente novamente.`
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          Academia técnica de Engenharia de Avaliações
        </h2>
        <p className="mt-1 text-sm text-slate-600 max-w-2xl">
          Trilhas práticas alinhadas às normas ABNT NBR 14653-1/2/3 e diretrizes IBAPE para padronização técnica da equipe.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-3">
          {ACADEMIA_MODULOS.map((mod) => {
            const p = state.academiaProgresso[mod.id];
            const active = mod.id === moduloAtivo.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  setModuloId(mod.id);
                  setRespostas({});
                  setResultadoMsg(null);
                }}
                className={`w-full text-left rounded-lg border p-4 transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono">{mod.codigo} · {mod.duracao_min} min</span>
                  {p?.concluido && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {p.nota}%
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-sm font-semibold text-slate-900">{mod.titulo}</div>
                <div className="mt-1 text-xs text-slate-600">{mod.norma}</div>
              </button>
            );
          })}
        </div>

        <section className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-6 space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <GraduationCap className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>{moduloAtivo.codigo}</span>
              <span aria-hidden="true">·</span>
              <span>{moduloAtivo.norma}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{moduloAtivo.nivel}</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-slate-900">{moduloAtivo.titulo}</h3>
            <p className="mt-1 text-sm text-slate-600">{moduloAtivo.resumo}</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-800 mb-2">Conteúdo técnico abordado</h4>
            <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
              {moduloAtivo.topicos.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-5">
            <h4 className="text-sm font-semibold text-slate-900">Verificação de aprendizagem</h4>
            {moduloAtivo.quiz.map((q, idx) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="text-sm font-medium text-slate-900">
                  {idx + 1}. {q.pergunta}
                </legend>
                <div className="space-y-2 pt-1">
                  {q.opcoes.map((opt, optIdx) => (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        respostas[q.id] === optIdx
                          ? 'border-blue-700 bg-blue-50 text-blue-950'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={respostas[q.id] === optIdx}
                        onChange={() => setRespostas((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className="h-3.5 w-3.5 text-blue-700"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}

            {resultadoMsg && (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-900">
                {resultadoMsg}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                {progresso?.concluido ? `Concluído com nota ${progresso.nota}%` : 'Mínimo de 70% para conclusão.'}
              </span>
              <button
                type="button"
                onClick={corrigirQuiz}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Corrigir avaliação
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
