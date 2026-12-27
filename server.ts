import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { calcularAvaliacaoNBR14653, calcularRossHeidecke } from './src/domains/engenharia/nbr14653';
import type { AgentDepartmentId, ElementoComparativo } from './src/shared/types/domain';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini fallback client (server-side only, never exposed to client)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface AIChatRequestBody {
  mensagem: string;
  agente: {
    id: string;
    nome: string;
    departamento_id: AgentDepartmentId;
    especialidade: string;
    is_coordenador: boolean;
    instrucoes_sistema: string;
    modelo_preferencial: string;
    suporta_visao: boolean;
  };
  projetoContexto?: {
    codigo: string;
    titulo: string;
    norma_principal: string;
    cliente_nome?: string;
    imovel_titulo?: string;
    area_privativa_m2?: number;
    resumo_calculo?: string;
    documentos_resumo?: string;
  };
  ragChunks: Array<{
    source_id: string;
    codigo_referencia: string;
    secao: string;
    conteudo: string;
  }>;
  historicoRecente?: Array<{ autor: string; conteudo: string }>;
}

interface StructuredAIResult {
  resposta: string;
  delegacoes: Array<{
    departamento_id: AgentDepartmentId;
    agente_nome: string;
    motivo: string;
  }>;
  provedor_ia: 'nvidia_nim' | 'gemini_fallback';
  modelo_utilizado: string;
}

const VALID_DEPARTMENTS: AgentDepartmentId[] = [
  'direcao_coordenacao',
  'pesquisa_mercado',
  'engenharia_avaliacoes',
  'documentacao_evidencias',
  'normas_conformidade',
  'vistorias_pericias',
  'laudos_producao',
  'auditoria_qualidade',
];

function buildSystemInstruction(body: AIChatRequestBody): string {
  const ragBlock =
    body.ragChunks.length > 0
      ? body.ragChunks
          .map(
            (c, i) =>
              `[FONTE ${i + 1}: ${c.codigo_referencia} — ${c.secao}]\n${c.conteudo}`
          )
          .join('\n\n')
      : 'Nenhum trecho específico recuperado da base para esta consulta.';

  const projBlock = body.projetoContexto
    ? `PROJETO EM CONTEXTO:
- Código: ${body.projetoContexto.codigo}
- Título: ${body.projetoContexto.titulo}
- Norma principal: ${body.projetoContexto.norma_principal}
- Cliente: ${body.projetoContexto.cliente_nome ?? 'N/I'}
- Imóvel: ${body.projetoContexto.imovel_titulo ?? 'N/I'} (${body.projetoContexto.area_privativa_m2 ?? 0} m²)
- Resumo Determinístico do Cálculo: ${body.projetoContexto.resumo_calculo ?? 'Sem cálculo ativo ainda.'}
- Documentação anexada: ${body.projetoContexto.documentos_resumo ?? 'Nenhum documento informado.'}`
    : 'NENHUM PROJETO ESPECÍFICO SELECIONADO (consulta geral da plataforma).';

  return `Você é "${body.agente.nome}" (Departamento: ${body.agente.departamento_id}) na plataforma SaaS LaudoImob (Engenharia de Avaliações e Perícias Imobiliárias).

INSTRUÇÕES PERSISTIDAS DO AGENTE:
${body.agente.instrucoes_sistema}

REGRAS TÉCNICAS OBRIGATÓRIAS:
1. Responda sempre em Português do Brasil com tom técnico, claro, objetivo e profissional.
2. Consulte prioritariamente as FONTES DA BASE DE CONHECIMENTO abaixo. Nunca invente normas, números de artigos, fórmulas ou dados de mercado.
3. Cálculos matemáticos são EXCLUSIVAMENTE determinísticos (fornecidos pelo motor NBR 14653). Nunca estime ou invente valores monetários diferentes dos informados no contexto.
4. Quando citar uma norma presente nas fontes, mencione explicitamente seu código (ex.: NBR 14653-2:2011) e seção.
5. Se você for o Coordenador (${body.agente.is_coordenador ? 'SIM' : 'NÃO'}), indique até 2 delegações pertinentes em "delegacoes" usando apenas os IDs de departamento válidos: ${VALID_DEPARTMENTS.join(', ')}. Se não for coordenador ou não precisar delegar, retorne "delegacoes": [].

${projBlock}

FONTES DA BASE DE CONHECIMENTO (RAG):
${ragBlock}`;
}

async function callNvidiaNIM(
  body: AIChatRequestBody,
  systemInstruction: string
): Promise<StructuredAIResult | null> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (process.env.NVIDIA_BASE_URL || 'https://integrate.nvidia.com/v1').replace(/\/+$/, '');
  const model = body.agente.suporta_visao
    ? process.env.NVIDIA_VISION_MODEL || 'nvidia/llama-3.2-11b-vision-instruct'
    : process.env.NVIDIA_TEXT_MODEL || body.agente.modelo_preferencial || 'nvidia/llama-3.1-nemotron-70b-instruct';

  const historyText = (body.historicoRecente ?? [])
    .slice(-4)
    .map((m) => `${m.autor}: ${m.conteudo}`)
    .join('\n');

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: `${systemInstruction}\n\nResponda estritamente em JSON válido no formato: {"resposta": "...", "delegacoes": [{"departamento_id": "...", "agente_nome": "...", "motivo": "..."}]}`,
        },
        {
          role: 'user',
          content: historyText ? `Histórico recente:\n${historyText}\n\nSolicitação atual:\n${body.mensagem}` : body.mensagem,
        },
      ],
      temperature: 0.2,
      max_tokens: 900,
    }),
  });

  if (!response.ok) {
    throw new Error(`NVIDIA NIM respondeu com status ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!raw) throw new Error('Resposta vazia do provedor NVIDIA NIM.');

  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(cleaned) as {
      resposta?: string;
      delegacoes?: Array<{ departamento_id: AgentDepartmentId; agente_nome: string; motivo: string }>;
    };
    const delegacoesValidas = Array.isArray(parsed.delegacoes)
      ? parsed.delegacoes.filter((d) => VALID_DEPARTMENTS.includes(d.departamento_id))
      : [];
    return {
      resposta: parsed.resposta || raw,
      delegacoes: delegacoesValidas.slice(0, 3),
      provedor_ia: 'nvidia_nim',
      modelo_utilizado: model,
    };
  } catch {
    return {
      resposta: raw,
      delegacoes: [],
      provedor_ia: 'nvidia_nim',
      modelo_utilizado: model,
    };
  }
}

async function callGeminiFallback(
  body: AIChatRequestBody,
  systemInstruction: string
): Promise<StructuredAIResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Nenhum provedor de IA configurado no servidor. Defina NVIDIA_API_KEY ou GEMINI_API_KEY nas configurações de ambiente.'
    );
  }

  const historyText = (body.historicoRecente ?? [])
    .slice(-4)
    .map((m) => `${m.autor}: ${m.conteudo}`)
    .join('\n');

  const prompt = historyText
    ? `Histórico recente da conversa:\n${historyText}\n\nNova solicitação do usuário:\n${body.mensagem}`
    : body.mensagem;

  const model = 'gemini-helium';
  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          resposta: {
            type: 'string',
            description: 'Resposta técnica clara e bem estruturada em Português do Brasil citando fontes quando pertinente.',
          },
          delegacoes: {
            type: 'array',
            description: 'Lista de até 2 delegações recomendadas a departamentos especialistas.',
            items: {
              type: 'object',
              properties: {
                departamento_id: { type: 'string' },
                agente_nome: { type: 'string' },
                motivo: { type: 'string' },
              },
              required: ['departamento_id', 'agente_nome', 'motivo'],
            },
          },
        },
        required: ['resposta', 'delegacoes'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('O provedor de IA não retornou conteúdo textual.');
  }

  const parsed = JSON.parse(rawText) as {
    resposta?: string;
    delegacoes?: Array<{ departamento_id: string; agente_nome: string; motivo: string }>;
  };

  const delegacoesValidas = (parsed.delegacoes ?? [])
    .filter((d): d is { departamento_id: AgentDepartmentId; agente_nome: string; motivo: string } =>
      VALID_DEPARTMENTS.includes(d.departamento_id as AgentDepartmentId)
    )
    .slice(0, 3);

  return {
    resposta: parsed.resposta || rawText,
    delegacoes: delegacoesValidas,
    provedor_ia: 'gemini_fallback',
    modelo_utilizado: model,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health & integration availability (booleans only, zero secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      supabase_project_id: 'feokrnmcqfgumlhqdaov',
      supabase_configured: Boolean(
        process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      nvidia_nim_configured: Boolean(process.env.NVIDIA_API_KEY?.trim()),
      gemini_fallback_configured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      extrator_producao_configured: Boolean(process.env.IMOVEL_EXTRACTOR_URL?.trim()),
    });
  });

  // Deterministic NBR 14653-2 server calculation endpoint
  app.post('/api/calculos/nbr14653', (req: Request, res: Response) => {
    try {
      const { elementos, areaAvaliandoM2, criterioSaneamento } = req.body as {
        elementos?: ElementoComparativo[];
        areaAvaliandoM2?: number;
        criterioSaneamento?: 'chauvenet' | 'iqr_30' | 'nenhum';
      };

      if (!Array.isArray(elementos) || typeof areaAvaliandoM2 !== 'number' || areaAvaliandoM2 <= 0) {
        res.status(400).json({ error: 'Parâmetros inválidos: forneça lista de elementos e área positiva.' });
        return;
      }

      const resultado = calcularAvaliacaoNBR14653(
        elementos,
        areaAvaliandoM2,
        criterioSaneamento ?? 'chauvenet'
      );
      res.json({ resultado });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao executar cálculo determinístico.',
      });
    }
  });

  app.post('/api/calculos/ross-heidecke', (req: Request, res: Response) => {
    try {
      const { valorNovo, idadeAnos, vidaUtilAnos, conservacao, residualPct } = req.body as {
        valorNovo: number;
        idadeAnos: number;
        vidaUtilAnos: number;
        conservacao: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
        residualPct?: number;
      };
      if (typeof valorNovo !== 'number' || valorNovo <= 0 || typeof vidaUtilAnos !== 'number' || vidaUtilAnos <= 0) {
        res.status(400).json({ error: 'Informe valor de novo e vida útil positivos.' });
        return;
      }
      res.json({
        resultado: calcularRossHeidecke(valorNovo, idadeAnos ?? 0, vidaUtilAnos, conservacao ?? 'C', residualPct ?? 0.2),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao calcular depreciação Ross-Heidecke.',
      });
    }
  });

  // Multi-provider AI orchestration (NVIDIA NIM first, Gemini Interactions API fallback)
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const body = req.body as AIChatRequestBody | undefined;
    if (!body?.mensagem || typeof body.mensagem !== 'string' || !body.agente?.nome) {
      res.status(400).json({ error: 'Informe mensagem e agente válidos.' });
      return;
    }

    const systemInstruction = buildSystemInstruction(body);

    try {
      let result: StructuredAIResult | null = null;
      if (process.env.NVIDIA_API_KEY?.trim()) {
        try {
          result = await callNvidiaNIM(body, systemInstruction);
        } catch (nvidiaErr) {
          console.warn('[AI Orchestrator] NVIDIA NIM indisponível, acionando fallback:', nvidiaErr);
        }
      }

      if (!result) {
        result = await callGeminiFallback(body, systemInstruction);
      }

      res.json(result);
    } catch (err) {
      console.error('[AI Orchestrator] Falha ao processar solicitação:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Falha de comunicação com os provedores de IA.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build de produção não encontrado.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LaudoImob server rodando em http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Erro fatal ao iniciar servidor LaudoImob:', err);
  process.exit(1);
});
