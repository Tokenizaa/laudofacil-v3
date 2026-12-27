import type { ElementoComparativo } from '../../shared/types/domain';

export type GrauClassificacao = 'III' | 'II' | 'I' | 'Nao_Enquadrado';

export interface ElementoHomogeneizado {
  elemento: ElementoComparativo;
  valor_unitario_original: number;
  fator_composto: number;
  valor_unitario_homogeneizado: number;
  desvio_percentual_media: number;
  z_score: number;
  excluido_saneamento: boolean;
  motivo_exclusao?: string;
}

export interface ResultadoAvaliacaoNBR {
  total_elementos_informados: number;
  total_elementos_saneados: number;
  area_avaliando_m2: number;
  media_original: number;
  media_homogeneizada: number;
  mediana_homogeneizada: number;
  desvio_padrao: number;
  variancia: number;
  coeficiente_variacao_pct: number;
  graus_liberdade: number;
  t_student_80: number;
  erro_padrao_media: number;
  ic_80_inferior: number;
  ic_80_superior: number;
  amplitude_ic_80_pct: number;
  valor_total_estimado: number;
  valor_total_min_ic: number;
  valor_total_max_ic: number;
  campo_arbitrio_inferior: number;
  campo_arbitrio_superior: number;
  grau_precisao: GrauClassificacao;
  grau_fundamentacao: GrauClassificacao;
  justificativa_precisao: string;
  justificativa_fundamentacao: string;
  elementos_processados: ElementoHomogeneizado[];
  formula_referencia: string;
  criterio_saneamento: 'chauvenet' | 'iqr_30' | 'nenhum';
}

export interface ResultadoRossHeidecke {
  valor_novo_reproducao: number;
  idade_aparente_anos: number;
  vida_util_anos: number;
  razao_idade_pct: number;
  estado_conservacao: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
  coeficiente_heidecke: number;
  fator_k_depreciacao: number;
  depreciacao_percentual: number;
  valor_depreciado: number;
}

/**
 * Tabela bilateral de t-Student a 80% de confiança (alpha/2 = 0.10)
 * Utilizada para determinação do intervalo de confiança na ABNT NBR 14653-2.
 */
const T_STUDENT_80: Record<number, number> = {
  1: 3.078,
  2: 1.886,
  3: 1.638,
  4: 1.533,
  5: 1.476,
  6: 1.440,
  7: 1.415,
  8: 1.397,
  9: 1.383,
  10: 1.372,
  11: 1.363,
  12: 1.356,
  13: 1.350,
  14: 1.345,
  15: 1.341,
  16: 1.337,
  17: 1.333,
  18: 1.330,
  19: 1.328,
  20: 1.325,
  25: 1.316,
  30: 1.310,
  40: 1.303,
  60: 1.296,
  120: 1.289,
};

/**
 * Valores críticos de Chauvenet (d/s) para amostra de tamanho n
 */
const CHAUVENET_CRITICO: Record<number, number> = {
  3: 1.38,
  4: 1.54,
  5: 1.65,
  6: 1.73,
  7: 1.80,
  8: 1.87,
  9: 1.91,
  10: 1.96,
  12: 2.04,
  15: 2.13,
  20: 2.24,
  25: 2.33,
  30: 2.39,
};

/**
 * Coeficientes de estado de conservação de Heidecke (Tabela oficial)
 */
const HEIDECKE_C: Record<'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H', number> = {
  A: 0.0000, // Novo
  B: 0.0032, // Entre novo e regular
  C: 0.0252, // Regular
  D: 0.0809, // Entre regular e reparos simples
  E: 0.1810, // Reparos simples
  F: 0.3320, // Entre reparos simples e importantes
  G: 0.5260, // Reparos importantes
  H: 0.7520, // Sem valor / demolição
};

export function obterTStudent80(grausLiberdade: number): number {
  if (grausLiberdade <= 0) return 3.078;
  if (T_STUDENT_80[grausLiberdade] !== undefined) return T_STUDENT_80[grausLiberdade];
  if (grausLiberdade > 120) return 1.282;
  const keys = Object.keys(T_STUDENT_80).map(Number).sort((a, b) => a - b);
  let lower = keys[0];
  let upper = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (grausLiberdade > keys[i] && grausLiberdade < keys[i + 1]) {
      lower = keys[i];
      upper = keys[i + 1];
      break;
    }
  }
  const ratio = (grausLiberdade - lower) / (upper - lower);
  return Number((T_STUDENT_80[lower] + ratio * (T_STUDENT_80[upper] - T_STUDENT_80[lower])).toFixed(3));
}

export function obterChauvenetCritico(n: number): number {
  if (n <= 3) return 1.38;
  if (CHAUVENET_CRITICO[n] !== undefined) return CHAUVENET_CRITICO[n];
  if (n >= 30) return 2.39;
  const keys = Object.keys(CHAUVENET_CRITICO).map(Number).sort((a, b) => a - b);
  let lower = keys[0];
  let upper = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (n > keys[i] && n < keys[i + 1]) {
      lower = keys[i];
      upper = keys[i + 1];
      break;
    }
  }
  const ratio = (n - lower) / (upper - lower);
  return Number((CHAUVENET_CRITICO[lower] + ratio * (CHAUVENET_CRITICO[upper] - CHAUVENET_CRITICO[lower])).toFixed(2));
}

function calcularMedia(valores: number[]): number {
  if (valores.length === 0) return 0;
  return valores.reduce((acc, v) => acc + v, 0) / valores.length;
}

function calcularMediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const sorted = [...valores].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function calcularDesvioPadraoAmostral(valores: number[], media: number): number {
  if (valores.length <= 1) return 0;
  const somaQuadrados = valores.reduce((acc, v) => acc + Math.pow(v - media, 2), 0);
  return Math.sqrt(somaQuadrados / (valores.length - 1));
}

/**
 * Executa o tratamento determinístico por fatores conforme ABNT NBR 14653-2.
 * Não utiliza probabilidades generativas ou heurísticas não auditáveis.
 */
export function calcularAvaliacaoNBR14653(
  elementos: ElementoComparativo[],
  areaAvaliandoM2: number,
  criterioSaneamento: 'chauvenet' | 'iqr_30' | 'nenhum' = 'chauvenet'
): ResultadoAvaliacaoNBR {
  const ativos = elementos.filter((e) => e.ativo && e.area_m2 > 0 && e.valor_total > 0);
  const areaSegura = Math.max(areaAvaliandoM2, 0.01);

  if (ativos.length === 0) {
    return {
      total_elementos_informados: elementos.length,
      total_elementos_saneados: 0,
      area_avaliando_m2: areaSegura,
      media_original: 0,
      media_homogeneizada: 0,
      mediana_homogeneizada: 0,
      desvio_padrao: 0,
      variancia: 0,
      coeficiente_variacao_pct: 0,
      graus_liberdade: 0,
      t_student_80: 0,
      erro_padrao_media: 0,
      ic_80_inferior: 0,
      ic_80_superior: 0,
      amplitude_ic_80_pct: 0,
      valor_total_estimado: 0,
      valor_total_min_ic: 0,
      valor_total_max_ic: 0,
      campo_arbitrio_inferior: 0,
      campo_arbitrio_superior: 0,
      grau_precisao: 'Nao_Enquadrado',
      grau_fundamentacao: 'Nao_Enquadrado',
      justificativa_precisao: 'Nenhum elemento comparativo ativo para cálculo.',
      justificativa_fundamentacao: 'É necessário ao menos 3 elementos válidos para enquadramento inicial.',
      elementos_processados: [],
      formula_referencia: 'Vu_homog = (Valor_total / Área) × F_oferta × F_área × F_local × F_padrão × F_conserv',
      criterio_saneamento: criterioSaneamento,
    };
  }

  // Passo 1: Cálculo dos valores unitários originais e homogeneizados
  const preliminares = ativos.map((el) => {
    const vuOriginal = el.valor_total / el.area_m2;
    const fatorComposto =
      el.fator_oferta *
      el.fator_area *
      el.fator_localizacao *
      el.fator_padrao *
      el.fator_conservacao;
    const vuHomog = vuOriginal * fatorComposto;
    return { elemento: el, vuOriginal, fatorComposto, vuHomog };
  });

  const mediaInicial = calcularMedia(preliminares.map((p) => p.vuHomog));
  const dpInicial = calcularDesvioPadraoAmostral(
    preliminares.map((p) => p.vuHomog),
    mediaInicial
  );
  const limiteChauvenet = obterChauvenetCritico(preliminares.length);

  // Passo 2: Saneamento determinístico (Chauvenet ou Faixa ±30% da média)
  const processados: ElementoHomogeneizado[] = preliminares.map((p) => {
    const desvioPct = mediaInicial > 0 ? ((p.vuHomog - mediaInicial) / mediaInicial) * 100 : 0;
    const zScore = dpInicial > 0 ? Math.abs(p.vuHomog - mediaInicial) / dpInicial : 0;
    let excluido = false;
    let motivo: string | undefined;

    if (preliminares.length >= 3) {
      if (criterioSaneamento === 'chauvenet' && zScore > limiteChauvenet) {
        excluido = true;
        motivo = `Excluído pelo Critério de Chauvenet (|z| = ${zScore.toFixed(2)} > ${limiteChauvenet.toFixed(2)})`;
      } else if (criterioSaneamento === 'iqr_30' && Math.abs(desvioPct) > 30) {
        excluido = true;
        motivo = `Excluído por desvio superior a ±30% da média inicial (${desvioPct.toFixed(1)}%)`;
      }
    }

    return {
      elemento: p.elemento,
      valor_unitario_original: Number(p.vuOriginal.toFixed(2)),
      fator_composto: Number(p.fatorComposto.toFixed(4)),
      valor_unitario_homogeneizado: Number(p.vuHomog.toFixed(2)),
      desvio_percentual_media: Number(desvioPct.toFixed(2)),
      z_score: Number(zScore.toFixed(3)),
      excluido_saneamento: excluido,
      motivo_exclusao: motivo,
    };
  });

  const validos = processados.filter((p) => !p.excluido_saneamento);
  const amostraFinal = validos.length >= 1 ? validos : processados;

  const vuOriginaisFinais = amostraFinal.map((p) => p.valor_unitario_original);
  const vuHomogFinais = amostraFinal.map((p) => p.valor_unitario_homogeneizado);

  const mediaOriginal = calcularMedia(vuOriginaisFinais);
  const mediaHomogeneizada = calcularMedia(vuHomogFinais);
  const medianaHomogeneizada = calcularMediana(vuHomogFinais);
  const desvioPadrao = calcularDesvioPadraoAmostral(vuHomogFinais, mediaHomogeneizada);
  const variancia = Math.pow(desvioPadrao, 2);
  const cvPct = mediaHomogeneizada > 0 ? (desvioPadrao / mediaHomogeneizada) * 100 : 0;

  const n = amostraFinal.length;
  const grausLiberdade = Math.max(n - 1, 0);
  const tStudent80 = obterTStudent80(grausLiberdade);
  const erroPadraoMedia = n > 0 ? desvioPadrao / Math.sqrt(n) : 0;
  const margemErro = n > 1 ? tStudent80 * erroPadraoMedia : 0;

  const icInf = Math.max(0, mediaHomogeneizada - margemErro);
  const icSup = mediaHomogeneizada + margemErro;
  const amplitudeIcPct = mediaHomogeneizada > 0 ? ((icSup - icInf) / mediaHomogeneizada) * 100 : 0;

  // Atualiza desvio relativo à média final para auditoria
  for (const item of processados) {
    item.desvio_percentual_media =
      mediaHomogeneizada > 0
        ? Number((((item.valor_unitario_homogeneizado - mediaHomogeneizada) / mediaHomogeneizada) * 100).toFixed(2))
        : 0;
  }

  // Classificação ABNT NBR 14653-2 — Grau de Precisão (Tabela 2, amplitude IC 80%)
  const fmtPct = (v: number) => v.toFixed(1).replace('.', ',');
  let grauPrecisao: GrauClassificacao = 'Nao_Enquadrado';
  let justificativaPrecisao = '';
  if (n < 3) {
    grauPrecisao = 'Nao_Enquadrado';
    justificativaPrecisao = `Amostra saneada com ${n} dados (mínimo de 3 exigido para aferição estatística de precisão).`;
  } else if (amplitudeIcPct <= 30) {
    grauPrecisao = 'III';
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (≤ 30%), atendendo ao Grau III da ABNT NBR 14653-2.`;
  } else if (amplitudeIcPct <= 40) {
    grauPrecisao = 'II';
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (entre 30% e 40%), atendendo ao Grau II da ABNT NBR 14653-2.`;
  } else if (amplitudeIcPct <= 50) {
    grauPrecisao = 'I';
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (entre 40% e 50%), atendendo ao Grau I da ABNT NBR 14653-2.`;
  } else {
    grauPrecisao = 'Nao_Enquadrado';
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (> 50%), excedendo o limite máximo do Grau I.`;
  }

  // Classificação ABNT NBR 14653-2 — Grau de Fundamentação (tratamento por fatores)
  const fatoresNoIntervaloEstrito = amostraFinal.every(
    (item) => item.fator_composto >= 0.8 && item.fator_composto <= 1.25
  );
  const fatoresNoIntervaloMedio = amostraFinal.every(
    (item) => item.fator_composto >= 0.67 && item.fator_composto <= 1.5
  );

  let grauFundamentacao: GrauClassificacao = 'Nao_Enquadrado';
  let justificativaFundamentacao = '';
  if (n >= 12 && fatoresNoIntervaloEstrito && cvPct <= 20) {
    grauFundamentacao = 'III';
    justificativaFundamentacao = `${n} dados efetivos (≥ 12), fatores compostos entre 0,80 e 1,25 e CV de ${fmtPct(cvPct)}%.`;
  } else if (n >= 5 && fatoresNoIntervaloMedio) {
    grauFundamentacao = 'II';
    justificativaFundamentacao = `${n} dados efetivos (≥ 5) e fatores compostos contidos entre 0,67 e 1,50 (Grau II).`;
  } else if (n >= 3) {
    grauFundamentacao = 'I';
    justificativaFundamentacao = `${n} dados efetivos (≥ 3). Recomenda-se ampliar amostra ou calibrar fatores para elevar ao Grau II/III.`;
  } else {
    grauFundamentacao = 'Nao_Enquadrado';
    justificativaFundamentacao = `Quantidade mínima de 3 elementos comparativos não atingida após saneamento (${n} válido).`;
  }

  const valorTotalEstimado = mediaHomogeneizada * areaSegura;
  return {
    total_elementos_informados: elementos.length,
    total_elementos_saneados: n,
    area_avaliando_m2: areaSegura,
    media_original: Number(mediaOriginal.toFixed(2)),
    media_homogeneizada: Number(mediaHomogeneizada.toFixed(2)),
    mediana_homogeneizada: Number(medianaHomogeneizada.toFixed(2)),
    desvio_padrao: Number(desvioPadrao.toFixed(2)),
    variancia: Number(variancia.toFixed(2)),
    coeficiente_variacao_pct: Number(cvPct.toFixed(2)),
    graus_liberdade: grausLiberdade,
    t_student_80: tStudent80,
    erro_padrao_media: Number(erroPadraoMedia.toFixed(2)),
    ic_80_inferior: Number(icInf.toFixed(2)),
    ic_80_superior: Number(icSup.toFixed(2)),
    amplitude_ic_80_pct: Number(amplitudeIcPct.toFixed(2)),
    valor_total_estimado: Number(valorTotalEstimado.toFixed(2)),
    valor_total_min_ic: Number((icInf * areaSegura).toFixed(2)),
    valor_total_max_ic: Number((icSup * areaSegura).toFixed(2)),
    campo_arbitrio_inferior: Number((valorTotalEstimado * 0.85).toFixed(2)),
    campo_arbitrio_superior: Number((valorTotalEstimado * 1.15).toFixed(2)),
    grau_precisao: grauPrecisao,
    grau_fundamentacao: grauFundamentacao,
    justificativa_precisao: justificativaPrecisao,
    justificativa_fundamentacao: justificativaFundamentacao,
    elementos_processados: processados,
    formula_referencia: 'Vu_homog = (Valor_total / Área) × F_oferta × F_área × F_local × F_padrão × F_conserv',
    criterio_saneamento: criterioSaneamento,
  };
}

/**
 * Método de Depreciação de Ross-Heidecke (Custo de Reprodução / Método Evolutivo)
 * k = c + (1 - c) × 0.5 × (i/n + (i/n)²)
 */
export function calcularRossHeidecke(
  valorNovoReproducao: number,
  idadeAparenteAnos: number,
  vidaUtilAnos: number,
  estadoConservacao: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H',
  valorResidualPct = 0.2
): ResultadoRossHeidecke {
  const vidaUtil = Math.max(vidaUtilAnos, 1);
  const razao = Math.min(Math.max(idadeAparenteAnos / vidaUtil, 0), 1);
  const c = HEIDECKE_C[estadoConservacao];
  const r = 0.5 * (razao + razao * razao); // Parcela de Ross
  const fatorK = c + (1 - c) * r; // Depreciação combinada Ross-Heidecke
  const depreciacaoEfetiva = fatorK * (1 - valorResidualPct);
  const valorDepreciado = valorNovoReproducao * (1 - depreciacaoEfetiva);

  return {
    valor_novo_reproducao: Number(valorNovoReproducao.toFixed(2)),
    idade_aparente_anos: idadeAparenteAnos,
    vida_util_anos: vidaUtil,
    razao_idade_pct: Number((razao * 100).toFixed(2)),
    estado_conservacao: estadoConservacao,
    coeficiente_heidecke: c,
    fator_k_depreciacao: Number(fatorK.toFixed(4)),
    depreciacao_percentual: Number((depreciacaoEfetiva * 100).toFixed(2)),
    valor_depreciado: Number(Math.max(0, valorDepreciado).toFixed(2)),
  };
}
