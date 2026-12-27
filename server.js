// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

// src/domains/engenharia/nbr14653.ts
var T_STUDENT_80 = {
  1: 3.078,
  2: 1.886,
  3: 1.638,
  4: 1.533,
  5: 1.476,
  6: 1.44,
  7: 1.415,
  8: 1.397,
  9: 1.383,
  10: 1.372,
  11: 1.363,
  12: 1.356,
  13: 1.35,
  14: 1.345,
  15: 1.341,
  16: 1.337,
  17: 1.333,
  18: 1.33,
  19: 1.328,
  20: 1.325,
  25: 1.316,
  30: 1.31,
  40: 1.303,
  60: 1.296,
  120: 1.289
};
var CHAUVENET_CRITICO = {
  3: 1.38,
  4: 1.54,
  5: 1.65,
  6: 1.73,
  7: 1.8,
  8: 1.87,
  9: 1.91,
  10: 1.96,
  12: 2.04,
  15: 2.13,
  20: 2.24,
  25: 2.33,
  30: 2.39
};
var HEIDECKE_C = {
  A: 0,
  // Novo
  B: 32e-4,
  // Entre novo e regular
  C: 0.0252,
  // Regular
  D: 0.0809,
  // Entre regular e reparos simples
  E: 0.181,
  // Reparos simples
  F: 0.332,
  // Entre reparos simples e importantes
  G: 0.526,
  // Reparos importantes
  H: 0.752
  // Sem valor / demolição
};
function obterTStudent80(grausLiberdade) {
  if (grausLiberdade <= 0) return 3.078;
  if (T_STUDENT_80[grausLiberdade] !== void 0) return T_STUDENT_80[grausLiberdade];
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
function obterChauvenetCritico(n) {
  if (n <= 3) return 1.38;
  if (CHAUVENET_CRITICO[n] !== void 0) return CHAUVENET_CRITICO[n];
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
function calcularMedia(valores) {
  if (valores.length === 0) return 0;
  return valores.reduce((acc, v) => acc + v, 0) / valores.length;
}
function calcularMediana(valores) {
  if (valores.length === 0) return 0;
  const sorted = [...valores].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}
function calcularDesvioPadraoAmostral(valores, media) {
  if (valores.length <= 1) return 0;
  const somaQuadrados = valores.reduce((acc, v) => acc + Math.pow(v - media, 2), 0);
  return Math.sqrt(somaQuadrados / (valores.length - 1));
}
function calcularAvaliacaoNBR14653(elementos, areaAvaliandoM2, criterioSaneamento = "chauvenet") {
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
      grau_precisao: "Nao_Enquadrado",
      grau_fundamentacao: "Nao_Enquadrado",
      justificativa_precisao: "Nenhum elemento comparativo ativo para c\xE1lculo.",
      justificativa_fundamentacao: "\xC9 necess\xE1rio ao menos 3 elementos v\xE1lidos para enquadramento inicial.",
      elementos_processados: [],
      formula_referencia: "Vu_homog = (Valor_total / \xC1rea) \xD7 F_oferta \xD7 F_\xE1rea \xD7 F_local \xD7 F_padr\xE3o \xD7 F_conserv",
      criterio_saneamento: criterioSaneamento
    };
  }
  const preliminares = ativos.map((el) => {
    const vuOriginal = el.valor_total / el.area_m2;
    const fatorComposto = el.fator_oferta * el.fator_area * el.fator_localizacao * el.fator_padrao * el.fator_conservacao;
    const vuHomog = vuOriginal * fatorComposto;
    return { elemento: el, vuOriginal, fatorComposto, vuHomog };
  });
  const mediaInicial = calcularMedia(preliminares.map((p) => p.vuHomog));
  const dpInicial = calcularDesvioPadraoAmostral(
    preliminares.map((p) => p.vuHomog),
    mediaInicial
  );
  const limiteChauvenet = obterChauvenetCritico(preliminares.length);
  const processados = preliminares.map((p) => {
    const desvioPct = mediaInicial > 0 ? (p.vuHomog - mediaInicial) / mediaInicial * 100 : 0;
    const zScore = dpInicial > 0 ? Math.abs(p.vuHomog - mediaInicial) / dpInicial : 0;
    let excluido = false;
    let motivo;
    if (preliminares.length >= 3) {
      if (criterioSaneamento === "chauvenet" && zScore > limiteChauvenet) {
        excluido = true;
        motivo = `Exclu\xEDdo pelo Crit\xE9rio de Chauvenet (|z| = ${zScore.toFixed(2)} > ${limiteChauvenet.toFixed(2)})`;
      } else if (criterioSaneamento === "iqr_30" && Math.abs(desvioPct) > 30) {
        excluido = true;
        motivo = `Exclu\xEDdo por desvio superior a \xB130% da m\xE9dia inicial (${desvioPct.toFixed(1)}%)`;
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
      motivo_exclusao: motivo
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
  const cvPct = mediaHomogeneizada > 0 ? desvioPadrao / mediaHomogeneizada * 100 : 0;
  const n = amostraFinal.length;
  const grausLiberdade = Math.max(n - 1, 0);
  const tStudent80 = obterTStudent80(grausLiberdade);
  const erroPadraoMedia = n > 0 ? desvioPadrao / Math.sqrt(n) : 0;
  const margemErro = n > 1 ? tStudent80 * erroPadraoMedia : 0;
  const icInf = Math.max(0, mediaHomogeneizada - margemErro);
  const icSup = mediaHomogeneizada + margemErro;
  const amplitudeIcPct = mediaHomogeneizada > 0 ? (icSup - icInf) / mediaHomogeneizada * 100 : 0;
  for (const item of processados) {
    item.desvio_percentual_media = mediaHomogeneizada > 0 ? Number(((item.valor_unitario_homogeneizado - mediaHomogeneizada) / mediaHomogeneizada * 100).toFixed(2)) : 0;
  }
  const fmtPct = (v) => v.toFixed(1).replace(".", ",");
  let grauPrecisao = "Nao_Enquadrado";
  let justificativaPrecisao = "";
  if (n < 3) {
    grauPrecisao = "Nao_Enquadrado";
    justificativaPrecisao = `Amostra saneada com ${n} dados (m\xEDnimo de 3 exigido para aferi\xE7\xE3o estat\xEDstica de precis\xE3o).`;
  } else if (amplitudeIcPct <= 30) {
    grauPrecisao = "III";
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (\u2264 30%), atendendo ao Grau III da ABNT NBR 14653-2.`;
  } else if (amplitudeIcPct <= 40) {
    grauPrecisao = "II";
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (entre 30% e 40%), atendendo ao Grau II da ABNT NBR 14653-2.`;
  } else if (amplitudeIcPct <= 50) {
    grauPrecisao = "I";
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (entre 40% e 50%), atendendo ao Grau I da ABNT NBR 14653-2.`;
  } else {
    grauPrecisao = "Nao_Enquadrado";
    justificativaPrecisao = `Amplitude do IC 80% de ${fmtPct(amplitudeIcPct)}% (> 50%), excedendo o limite m\xE1ximo do Grau I.`;
  }
  const fatoresNoIntervaloEstrito = amostraFinal.every(
    (item) => item.fator_composto >= 0.8 && item.fator_composto <= 1.25
  );
  const fatoresNoIntervaloMedio = amostraFinal.every(
    (item) => item.fator_composto >= 0.67 && item.fator_composto <= 1.5
  );
  let grauFundamentacao = "Nao_Enquadrado";
  let justificativaFundamentacao = "";
  if (n >= 12 && fatoresNoIntervaloEstrito && cvPct <= 20) {
    grauFundamentacao = "III";
    justificativaFundamentacao = `${n} dados efetivos (\u2265 12), fatores compostos entre 0,80 e 1,25 e CV de ${fmtPct(cvPct)}%.`;
  } else if (n >= 5 && fatoresNoIntervaloMedio) {
    grauFundamentacao = "II";
    justificativaFundamentacao = `${n} dados efetivos (\u2265 5) e fatores compostos contidos entre 0,67 e 1,50 (Grau II).`;
  } else if (n >= 3) {
    grauFundamentacao = "I";
    justificativaFundamentacao = `${n} dados efetivos (\u2265 3). Recomenda-se ampliar amostra ou calibrar fatores para elevar ao Grau II/III.`;
  } else {
    grauFundamentacao = "Nao_Enquadrado";
    justificativaFundamentacao = `Quantidade m\xEDnima de 3 elementos comparativos n\xE3o atingida ap\xF3s saneamento (${n} v\xE1lido).`;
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
    formula_referencia: "Vu_homog = (Valor_total / \xC1rea) \xD7 F_oferta \xD7 F_\xE1rea \xD7 F_local \xD7 F_padr\xE3o \xD7 F_conserv",
    criterio_saneamento: criterioSaneamento
  };
}
function calcularRossHeidecke(valorNovoReproducao, idadeAparenteAnos, vidaUtilAnos, estadoConservacao, valorResidualPct = 0.2) {
  const vidaUtil = Math.max(vidaUtilAnos, 1);
  const razao = Math.min(Math.max(idadeAparenteAnos / vidaUtil, 0), 1);
  const c = HEIDECKE_C[estadoConservacao];
  const r = 0.5 * (razao + razao * razao);
  const fatorK = c + (1 - c) * r;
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
    valor_depreciado: Number(Math.max(0, valorDepreciado).toFixed(2))
  };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = 3e3;
var isProduction = process.env.NODE_ENV === "production";
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
var VALID_DEPARTMENTS = [
  "direcao_coordenacao",
  "pesquisa_mercado",
  "engenharia_avaliacoes",
  "documentacao_evidencias",
  "normas_conformidade",
  "vistorias_pericias",
  "laudos_producao",
  "auditoria_qualidade"
];
function buildSystemInstruction(body) {
  const ragBlock = body.ragChunks.length > 0 ? body.ragChunks.map(
    (c, i) => `[FONTE ${i + 1}: ${c.codigo_referencia} \u2014 ${c.secao}]
${c.conteudo}`
  ).join("\n\n") : "Nenhum trecho espec\xEDfico recuperado da base para esta consulta.";
  const projBlock = body.projetoContexto ? `PROJETO EM CONTEXTO:
- C\xF3digo: ${body.projetoContexto.codigo}
- T\xEDtulo: ${body.projetoContexto.titulo}
- Norma principal: ${body.projetoContexto.norma_principal}
- Cliente: ${body.projetoContexto.cliente_nome ?? "N/I"}
- Im\xF3vel: ${body.projetoContexto.imovel_titulo ?? "N/I"} (${body.projetoContexto.area_privativa_m2 ?? 0} m\xB2)
- Resumo Determin\xEDstico do C\xE1lculo: ${body.projetoContexto.resumo_calculo ?? "Sem c\xE1lculo ativo ainda."}
- Documenta\xE7\xE3o anexada: ${body.projetoContexto.documentos_resumo ?? "Nenhum documento informado."}` : "NENHUM PROJETO ESPEC\xCDFICO SELECIONADO (consulta geral da plataforma).";
  return `Voc\xEA \xE9 "${body.agente.nome}" (Departamento: ${body.agente.departamento_id}) na plataforma SaaS LaudoImob (Engenharia de Avalia\xE7\xF5es e Per\xEDcias Imobili\xE1rias).

INSTRU\xC7\xD5ES PERSISTIDAS DO AGENTE:
${body.agente.instrucoes_sistema}

REGRAS T\xC9CNICAS OBRIGAT\xD3RIAS:
1. Responda sempre em Portugu\xEAs do Brasil com tom t\xE9cnico, claro, objetivo e profissional.
2. Consulte prioritariamente as FONTES DA BASE DE CONHECIMENTO abaixo. Nunca invente normas, n\xFAmeros de artigos, f\xF3rmulas ou dados de mercado.
3. C\xE1lculos matem\xE1ticos s\xE3o EXCLUSIVAMENTE determin\xEDsticos (fornecidos pelo motor NBR 14653). Nunca estime ou invente valores monet\xE1rios diferentes dos informados no contexto.
4. Quando citar uma norma presente nas fontes, mencione explicitamente seu c\xF3digo (ex.: NBR 14653-2:2011) e se\xE7\xE3o.
5. Se voc\xEA for o Coordenador (${body.agente.is_coordenador ? "SIM" : "N\xC3O"}), indique at\xE9 2 delega\xE7\xF5es pertinentes em "delegacoes" usando apenas os IDs de departamento v\xE1lidos: ${VALID_DEPARTMENTS.join(", ")}. Se n\xE3o for coordenador ou n\xE3o precisar delegar, retorne "delegacoes": [].

${projBlock}

FONTES DA BASE DE CONHECIMENTO (RAG):
${ragBlock}`;
}
async function callNvidiaNIM(body, systemInstruction) {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) return null;
  const baseUrl = (process.env.NVIDIA_BASE_URL || "https://integrate.nvidia.com/v1").replace(/\/+$/, "");
  const model = body.agente.suporta_visao ? process.env.NVIDIA_VISION_MODEL || "nvidia/llama-3.2-11b-vision-instruct" : process.env.NVIDIA_TEXT_MODEL || body.agente.modelo_preferencial || "nvidia/llama-3.1-nemotron-70b-instruct";
  const historyText = (body.historicoRecente ?? []).slice(-4).map((m) => `${m.autor}: ${m.conteudo}`).join("\n");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: `${systemInstruction}

Responda estritamente em JSON v\xE1lido no formato: {"resposta": "...", "delegacoes": [{"departamento_id": "...", "agente_nome": "...", "motivo": "..."}]}`
        },
        {
          role: "user",
          content: historyText ? `Hist\xF3rico recente:
${historyText}

Solicita\xE7\xE3o atual:
${body.mensagem}` : body.mensagem
        }
      ],
      temperature: 0.2,
      max_tokens: 900
    })
  });
  if (!response.ok) {
    throw new Error(`NVIDIA NIM respondeu com status ${response.status}`);
  }
  const data = await response.json();
  const raw = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!raw) throw new Error("Resposta vazia do provedor NVIDIA NIM.");
  try {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(cleaned);
    const delegacoesValidas = Array.isArray(parsed.delegacoes) ? parsed.delegacoes.filter((d) => VALID_DEPARTMENTS.includes(d.departamento_id)) : [];
    return {
      resposta: parsed.resposta || raw,
      delegacoes: delegacoesValidas.slice(0, 3),
      provedor_ia: "nvidia_nim",
      modelo_utilizado: model
    };
  } catch {
    return {
      resposta: raw,
      delegacoes: [],
      provedor_ia: "nvidia_nim",
      modelo_utilizado: model
    };
  }
}
async function callGeminiFallback(body, systemInstruction) {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      "Nenhum provedor de IA configurado no servidor. Defina NVIDIA_API_KEY ou GEMINI_API_KEY nas configura\xE7\xF5es de ambiente."
    );
  }
  const historyText = (body.historicoRecente ?? []).slice(-4).map((m) => `${m.autor}: ${m.conteudo}`).join("\n");
  const prompt = historyText ? `Hist\xF3rico recente da conversa:
${historyText}

Nova solicita\xE7\xE3o do usu\xE1rio:
${body.mensagem}` : body.mensagem;
  const model = "gemini-helium";
  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          resposta: {
            type: "string",
            description: "Resposta t\xE9cnica clara e bem estruturada em Portugu\xEAs do Brasil citando fontes quando pertinente."
          },
          delegacoes: {
            type: "array",
            description: "Lista de at\xE9 2 delega\xE7\xF5es recomendadas a departamentos especialistas.",
            items: {
              type: "object",
              properties: {
                departamento_id: { type: "string" },
                agente_nome: { type: "string" },
                motivo: { type: "string" }
              },
              required: ["departamento_id", "agente_nome", "motivo"]
            }
          }
        },
        required: ["resposta", "delegacoes"]
      }
    }
  });
  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("O provedor de IA n\xE3o retornou conte\xFAdo textual.");
  }
  const parsed = JSON.parse(rawText);
  const delegacoesValidas = (parsed.delegacoes ?? []).filter(
    (d) => VALID_DEPARTMENTS.includes(d.departamento_id)
  ).slice(0, 3);
  return {
    resposta: parsed.resposta || rawText,
    delegacoes: delegacoesValidas,
    provedor_ia: "gemini_fallback",
    modelo_utilizado: model
  };
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      supabase_project_id: "feokrnmcqfgumlhqdaov",
      supabase_configured: Boolean(
        process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      nvidia_nim_configured: Boolean(process.env.NVIDIA_API_KEY?.trim()),
      gemini_fallback_configured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
      extrator_producao_configured: Boolean(process.env.IMOVEL_EXTRACTOR_URL?.trim())
    });
  });
  app.post("/api/calculos/nbr14653", (req, res) => {
    try {
      const { elementos, areaAvaliandoM2, criterioSaneamento } = req.body;
      if (!Array.isArray(elementos) || typeof areaAvaliandoM2 !== "number" || areaAvaliandoM2 <= 0) {
        res.status(400).json({ error: "Par\xE2metros inv\xE1lidos: forne\xE7a lista de elementos e \xE1rea positiva." });
        return;
      }
      const resultado = calcularAvaliacaoNBR14653(
        elementos,
        areaAvaliandoM2,
        criterioSaneamento ?? "chauvenet"
      );
      res.json({ resultado });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Erro ao executar c\xE1lculo determin\xEDstico."
      });
    }
  });
  app.post("/api/calculos/ross-heidecke", (req, res) => {
    try {
      const { valorNovo, idadeAnos, vidaUtilAnos, conservacao, residualPct } = req.body;
      if (typeof valorNovo !== "number" || valorNovo <= 0 || typeof vidaUtilAnos !== "number" || vidaUtilAnos <= 0) {
        res.status(400).json({ error: "Informe valor de novo e vida \xFAtil positivos." });
        return;
      }
      res.json({
        resultado: calcularRossHeidecke(valorNovo, idadeAnos ?? 0, vidaUtilAnos, conservacao ?? "C", residualPct ?? 0.2)
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Erro ao calcular deprecia\xE7\xE3o Ross-Heidecke."
      });
    }
  });
  app.post("/api/ai/chat", async (req, res) => {
    const body = req.body;
    if (!body?.mensagem || typeof body.mensagem !== "string" || !body.agente?.nome) {
      res.status(400).json({ error: "Informe mensagem e agente v\xE1lidos." });
      return;
    }
    const systemInstruction = buildSystemInstruction(body);
    try {
      let result = null;
      if (process.env.NVIDIA_API_KEY?.trim()) {
        try {
          result = await callNvidiaNIM(body, systemInstruction);
        } catch (nvidiaErr) {
          console.warn("[AI Orchestrator] NVIDIA NIM indispon\xEDvel, acionando fallback:", nvidiaErr);
        }
      }
      if (!result) {
        result = await callGeminiFallback(body, systemInstruction);
      }
      res.json(result);
    } catch (err) {
      console.error("[AI Orchestrator] Falha ao processar solicita\xE7\xE3o:", err);
      res.status(502).json({
        error: err instanceof Error ? err.message : "Falha de comunica\xE7\xE3o com os provedores de IA."
      });
    }
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build de produ\xE7\xE3o n\xE3o encontrado.");
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`LaudoImob server rodando em http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Erro fatal ao iniciar servidor LaudoImob:", err);
  process.exit(1);
});
