import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { MemberRole, MarketSearchCriteria } from './src/types/domain.ts';
import type { RawMarketListing } from './src/engine/marketResearchEngine.ts';
import {
  createAiAuthMiddleware,
  createSlidingWindowRateLimiter,
  createSupabaseUserAuthMiddleware,
  getSupabaseServerConfigSummary,
  type AiAuthContext,
  type MemberLookupResult,
  type VerifiedCaller,
} from './src/server/aiSecurity.ts';
import {
  getAiRouterConfig,
  listAiProviderStatuses,
  runAiModelRouter,
  type AiModelExecutor,
  type AiRouterConfig,
} from './src/server/aiRouter.ts';
import { retrieveGroundedEvidence, type RagInputRecord } from './src/server/ragEngine.ts';
import { lookupAndGeocodeBrazilianAddress } from './src/server/geocodeService.ts';
import {
  executeNationalMarketSearch,
  listNationalMarketProviderStatuses,
} from './src/server/nationalMarketResearch.ts';
import { collectPublicDemoPropertyListings } from './src/server/nationalMarketCollectors.ts';
import {
  getSupabasePublicRuntimeConfig,
  isSupabaseAdminConfigured,
  isSupabaseServerConfigured,
} from './src/server/supabaseAdmin.ts';
import {
  handleAgentsCatalog,
  handleAgentsChat,
  handleAgentsExecuteTask,
  handleAgentsPlan,
  handleOnboardingGuide,
  handleOperationalChatInterpret,
} from './src/server/agentApiHandlers.ts';
import {
  handleDocumentAdminStatus,
  handleGetAgentDocument,
  handleListAgentDocuments,
  handleListDocumentVersions,
  handleRestoreDocumentVersion,
  handleSaveDocumentVersion,
} from './src/server/agentDocumentHandlers.ts';
import {
  handleCreateKnowledgeSource,
  handleDeleteKnowledgeDocument,
  handleDocumentSignedUrl,
  handleGetKnowledgeDocument,
  handleKnowledgeCrawlRun,
  handleKnowledgeCrawlStatus,
  handleKnowledgeSearch,
  handleListKnowledgeDocuments,
  handleListKnowledgeSources,
  handleReindexDocument,
  handleUpdateKnowledgeSource,
} from './src/server/knowledgeApiHandlers.ts';
import {
  handleCreateKnowledgeLegalSource,
  handleDeleteKnowledgeLegalDocument,
  handleGetKnowledgeLegalDocument,
  handleLegalCrawlRun,
  handleLegalCrawlStatus,
  handleLegalCrossSearch,
  handleLegalDocumentSignedUrl,
  handleLegalSearch,
  handleListKnowledgeLegalDocuments,
  handleListKnowledgeLegalSources,
  handleListLegalDocumentVersions,
  handleReindexLegalDocument,
  handleUpdateKnowledgeLegalSource,
} from './src/server/knowledgeLegalApiHandlers.ts';
import {
  integrationsHealth,
  livenessHealth,
  readinessHealth,
} from './src/lib/healthChecks.ts';
import { getSupabaseAdminClient } from './src/server/supabaseAdmin.ts';
import type { VerifiedUserAuthContext } from './src/server/aiSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

const READ_ROLES: ReadonlyArray<MemberRole> = [
  'owner',
  'admin',
  'gestor',
  'revisor',
  'profissional',
  'avaliador',
  'perito',
];
const MARKET_ROLES: ReadonlyArray<MemberRole> = ['owner', 'admin', 'gestor', 'revisor'];
const ADMIN_ROLES: ReadonlyArray<MemberRole> = ['owner', 'admin'];

const AUTO_SEARCH_RUNS = new Map<
  string,
  {
    runId: string;
    orgId: string;
    status: string;
    createdAt: number;
    result?: unknown;
    error?: string;
  }
>();

const AUTO_SEARCH_TTL_MS = 30 * 60 * 1000;
const AUTO_SEARCH_MAX_ENTRIES = 500;

function pruneAutoSearchRuns(now = Date.now()): void {
  for (const [id, entry] of AUTO_SEARCH_RUNS.entries()) {
    if (now - entry.createdAt > AUTO_SEARCH_TTL_MS) {
      AUTO_SEARCH_RUNS.delete(id);
    }
  }
  if (AUTO_SEARCH_RUNS.size > AUTO_SEARCH_MAX_ENTRIES) {
    const sorted = Array.from(AUTO_SEARCH_RUNS.entries()).sort(
      (a, b) => a[1].createdAt - b[1].createdAt,
    );
    const excess = AUTO_SEARCH_RUNS.size - AUTO_SEARCH_MAX_ENTRIES;
    for (let i = 0; i < excess; i++) {
      AUTO_SEARCH_RUNS.delete(sorted[i][0]);
    }
  }
}

export interface CreateAppOptions {
  verifyToken?: (idToken: string) => Promise<VerifiedCaller>;
  lookupMember?: (params: {
    orgId: string;
    uid: string;
    idToken: string;
  }) => Promise<MemberLookupResult>;
  aiRouterConfig?: AiRouterConfig;
  aiExecutor?: AiModelExecutor;
  demoPropertyCollector?: (criteria: MarketSearchCriteria) => Promise<RawMarketListing[]>;
  attachVite?: boolean;
}

function makeMethodNotAllowed(allow: string) {
  return (_req: Request, res: Response) => {
    res.setHeader('Allow', allow);
    res.status(405).json({
      code: 'METHOD_NOT_ALLOWED',
      error: `Método não permitido. Utilize: ${allow}.`,
    });
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function getAuthContext(res: Response): AiAuthContext | undefined {
  return res.locals.aiAuth as AiAuthContext | undefined;
}

export async function createApp(options: CreateAppOptions = {}): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // Handle malformed JSON bodies cleanly on /api/*
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'body' in (err as { body?: unknown }) &&
      req.path.startsWith('/api/')
    ) {
      res.status(400).json({
        code: 'INVALID_JSON',
        error: 'Corpo da requisição JSON inválido ou malformado.',
      });
      return;
    }
    next(err);
  });

  const limiter = createSlidingWindowRateLimiter({ maxRequests: 60, windowMs: 60_000 });
  const aiRouterConfig = options.aiRouterConfig ?? getAiRouterConfig();
  const demoCollector = options.demoPropertyCollector ?? collectPublicDemoPropertyListings;

  const makeAuth = (allowedRoles: ReadonlyArray<MemberRole>) =>
    createAiAuthMiddleware({
      allowedRoles,
      limiter,
      verifyToken: options.verifyToken,
      lookupMember: options.lookupMember,
    });

  const userOnlyAuth = createSupabaseUserAuthMiddleware({
    limiter,
    verifyToken: options.verifyToken,
  });

  // Public liveness health check (never depends on external services)
  app.get('/api/health', (_req: Request, res: Response) => {
    const live = livenessHealth();
    const supabase = getSupabaseServerConfigSummary();
    res.json({
      ...live,
      supabaseConfigured: supabase.configured,
      supabaseAdminConfigured: supabase.adminConfigured,
      aiProvidersConfigured: listAiProviderStatuses(aiRouterConfig).some((p) => p.configured),
    });
  });

  // Public readiness check (reports dependency health without secrets)
  app.get('/api/health/ready', async (_req: Request, res: Response) => {
    const ready = await readinessHealth();
    res.status(ready.status === 'ok' ? 200 : 503).json(ready);
  });

  // Admin-only detailed integration health check
  app.get('/api/health/integrations', makeAuth(ADMIN_ROLES), async (_req: Request, res: Response) => {
    const status = await integrationsHealth();
    res.json(status);
  });

  // Public browser-safe runtime config (never exposes secrets)
  app.get('/api/config', (_req: Request, res: Response) => {
    const publicConfig = getSupabasePublicRuntimeConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: isSupabaseServerConfigured(),
      adminConfigured: isSupabaseAdminConfigured(),
      supabase: publicConfig
        ? { url: publicConfig.url, anonKey: publicConfig.anonKey }
        : null,
    });
  });

  // AI Providers status (GET & POST)
  const providersHandler = (_req: Request, res: Response) => {
    const providers = listAiProviderStatuses(aiRouterConfig);
    const geminiEntry = providers.find((p) => p.providerId === 'gemini_secondary');
    res.json({
      providers,
      geminiFallbackEnabled: Boolean(
        geminiEntry?.configured && aiRouterConfig.geminiApiKey && aiRouterConfig.nvidiaApiKey === undefined
      ),
    });
  };
  app.get('/api/ai/providers', makeAuth(READ_ROLES), providersHandler);
  app.post('/api/ai/providers', makeAuth(READ_ROLES), providersHandler);

  // AI Assist endpoint
  app.post('/api/ai/assist', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Informe um prompt válido para assistência técnica.' });
      return;
    }

    const task = typeof body.task === 'string' ? body.task : 'revisar_texto';
    const context = isPlainObject(body.context) ? body.context : {};
    const result = await runAiModelRouter(
      {
        task,
        systemInstruction:
          'Você é um assistente técnico de engenharia de avaliações (ABNT NBR 14653). Responda de forma objetiva, auditável e baseada apenas nos dados fornecidos.',
        userPrompt: `${prompt}\n\nContexto:\n${JSON.stringify(context)}`,
        evidenceCount: Math.max(1, Object.keys(context).length),
        requireEvidence: false,
      },
      { config: aiRouterConfig, executor: options.aiExecutor }
    );

    if (result.status !== 'success') {
      res.status(502).json({
        error: result.errorMessage || 'Nenhum provedor de IA disponível para responder.',
        execution: {
          task,
          status: result.status,
          selectedProviderId: result.selectedProviderId,
          attempts: result.attempts,
        },
      });
      return;
    }

    res.json({
      text: result.text || '',
      execution: {
        task,
        status: result.status,
        selectedProviderId: result.selectedProviderId,
        selectedModel: result.selectedModel,
        usedFallback: result.usedFallback,
        evidenceCount: Math.max(1, Object.keys(context).length),
      },
    });
  });
  app.all('/api/ai/assist', makeMethodNotAllowed('POST'));

  // AI Template structure analyzer
  app.post('/api/ai/analyze-template', makeAuth(ADMIN_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const rawText = typeof body.rawText === 'string' ? body.rawText.trim() : '';
    if (rawText.length < 15) {
      res.status(400).json({ error: 'Envie um texto de modelo com pelo menos 15 caracteres.' });
      return;
    }
    const result = await runAiModelRouter(
      {
        task: 'estruturar_modelo',
        systemInstruction:
          'Extraia a estrutura de seções do modelo de laudo em JSON com chaves suggestedName, sections (array de {number, title, content, required}) e notes.',
        userPrompt: rawText,
        expectJson: true,
        evidenceCount: 1,
        requireEvidence: false,
      },
      { config: aiRouterConfig, executor: options.aiExecutor }
    );
    if (result.status !== 'success') {
      res.status(502).json({ error: result.errorMessage || 'Falha ao analisar modelo.' });
      return;
    }
    let proposal: unknown = result.parsedJson;
    if (!proposal && result.text) {
      try {
        proposal = JSON.parse(result.text);
      } catch {
        proposal = { suggestedName: 'Modelo Analisado', sections: [], notes: result.text };
      }
    }
    res.json({ proposal });
  });
  app.all('/api/ai/analyze-template', makeMethodNotAllowed('POST'));

  // RAG retrieval endpoint
  app.post('/api/rag/retrieve', makeAuth(READ_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const records = Array.isArray(body.records) ? (body.records as RagInputRecord[]) : [];
    if (!query) {
      res.status(400).json({ error: 'Informe uma consulta válida para recuperação de evidências.' });
      return;
    }
    const result = await retrieveGroundedEvidence(records, {
      query,
      subjectCategory:
        typeof body.subjectCategory === 'string' ? (body.subjectCategory as any) : undefined,
      subjectType: typeof body.subjectType === 'string' ? body.subjectType : undefined,
      subjectCity: typeof body.subjectCity === 'string' ? body.subjectCity : undefined,
      excludeDemo: body.excludeDemo === true,
      topK: typeof body.topK === 'number' ? body.topK : 10,
    });
    res.json(result);
  });
  app.all('/api/rag/retrieve', makeMethodNotAllowed('POST'));

  // Market providers & search
  const marketProvidersHandler = (req: Request, res: Response) => {
    const city =
      typeof req.query.city === 'string'
        ? req.query.city
        : typeof req.body?.city === 'string'
        ? req.body.city
        : undefined;
    const state =
      typeof req.query.state === 'string'
        ? req.query.state
        : typeof req.body?.state === 'string'
        ? req.body.state
        : undefined;
    res.json({ providers: listNationalMarketProviderStatuses(city, state) });
  };
  app.get('/api/market/providers', makeAuth(MARKET_ROLES), marketProvidersHandler);
  app.post('/api/market/providers', makeAuth(MARKET_ROLES), marketProvidersHandler);

  app.post('/api/market/search', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    if (!isPlainObject(body.criteria)) {
      res.status(400).json({ error: 'Informe os critérios de pesquisa (criteria).' });
      return;
    }
    const result = await executeNationalMarketSearch(body.criteria as unknown as MarketSearchCriteria);
    res.json(result);
  });

  app.post('/api/market/auto-search', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const auth = getAuthContext(res);
    const body = isPlainObject(req.body) ? req.body : {};
    if (!isPlainObject(body.criteria)) {
      res.status(400).json({ error: 'Informe os critérios para pesquisa automática.' });
      return;
    }
    pruneAutoSearchRuns();
    const runId = `prun_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const entry = {
      runId,
      orgId: auth?.orgId ?? '',
      status: 'em_execucao',
      createdAt: Date.now(),
    };
    AUTO_SEARCH_RUNS.set(runId, entry);
    void executeNationalMarketSearch(body.criteria as unknown as MarketSearchCriteria)
      .then((result) => {
        AUTO_SEARCH_RUNS.set(runId, { ...entry, status: result.lifecycleStatus, result });
      })
      .catch((err) => {
        AUTO_SEARCH_RUNS.set(runId, {
          ...entry,
          status: 'falha_temporaria',
          error: err instanceof Error ? err.message : 'Falha na coleta automática.',
        });
      });
    res.status(202).json({ runId, status: 'em_execucao' });
  });

  app.post(
    '/api/market/auto-search/status',
    makeAuth(MARKET_ROLES),
    (req: Request, res: Response) => {
      const auth = getAuthContext(res);
      const body = isPlainObject(req.body) ? req.body : {};
      const runId = typeof body.runId === 'string' ? body.runId.trim() : '';
      if (!runId) {
        res.status(400).json({ error: 'Informe runId para consultar o andamento.' });
        return;
      }
      const entry = AUTO_SEARCH_RUNS.get(runId);
      if (!entry || (auth && entry.orgId && entry.orgId !== auth.orgId)) {
        res.status(404).json({
          code: 'AUTO_SEARCH_RUN_NOT_FOUND',
          status: 'falha_temporaria',
          runId,
          error: 'Execução de pesquisa não encontrada ou expirada.',
        });
        return;
      }
      res.json(entry);
    }
  );

  // Random public demo property selector (never fabricates fictional listings)
  app.post(
    '/api/demo/random-property',
    makeAuth(ADMIN_ROLES),
    async (req: Request, res: Response) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const criteria = isPlainObject(body.criteria)
        ? (body.criteria as unknown as MarketSearchCriteria)
        : ({ city: 'São Paulo', state: 'SP', propertyType: 'Apartamento' } as MarketSearchCriteria);
      try {
        const listings = await demoCollector(criteria);
        if (!Array.isArray(listings) || listings.length === 0) {
          res.status(404).json({
            code: 'DEMO_PROPERTY_NOT_FOUND',
            error:
              'Nenhum anúncio público compatível foi localizado. Nenhum dado fictício foi usado como substituto.',
          });
          return;
        }
        const selected = listings[Math.floor(Math.random() * listings.length)];
        res.json({
          isDemo: true,
          demoPurpose: 'afericao_da_plataforma',
          property: {
            title: selected.title,
            area: selected.area,
            totalPrice: selected.totalPrice,
            city: selected.city,
            state: selected.state,
            address: selected.address,
            neighborhood: selected.neighborhood,
            zipCode: selected.zipCode,
            propertyType: selected.propertyType,
            propertyCategory: selected.propertyCategory,
            bedrooms: selected.bedrooms,
            bathrooms: selected.bathrooms,
          },
          source: {
            name: selected.sourceName,
            url: selected.listingUrl,
            dataNature: selected.dataNature,
            transactionType: selected.transactionType,
          },
          selection: {
            strategy: 'random',
            candidateCount: listings.length,
          },
        });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Falha ao consultar anúncios públicos.',
        });
      }
    }
  );

  // Geocode lookup
  app.post('/api/geocode/lookup', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    try {
      const result = await lookupAndGeocodeBrazilianAddress({
        zipCode:
          typeof body.zipCode === 'string'
            ? body.zipCode
            : typeof body.cep === 'string'
            ? body.cep
            : undefined,
        street:
          typeof body.street === 'string'
            ? body.street
            : typeof body.address === 'string'
            ? body.address
            : undefined,
        streetNumber: typeof body.streetNumber === 'string' ? body.streetNumber : undefined,
        neighborhood: typeof body.neighborhood === 'string' ? body.neighborhood : undefined,
        city: typeof body.city === 'string' ? body.city : undefined,
        state: typeof body.state === 'string' ? body.state : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Falha na geocodificação.',
      });
    }
  });

  // Multi-agent endpoints
  app.get('/api/agents/catalog', makeAuth(READ_ROLES), async (_req: Request, res: Response) => {
    const auth = getAuthContext(res);
    const catalog = await handleAgentsCatalog(auth?.orgId ?? '');
    res.json({
      ...catalog,
      provider: {
        ...catalog.provider,
        geminiFallbackEnabled: false,
      },
    });
  });

  app.post('/api/agents/plan', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const out = await handleAgentsPlan(body);
    res.status(out.status).json(out.payload);
  });

  app.post(
    '/api/agents/execute-task',
    makeAuth(MARKET_ROLES),
    async (req: Request, res: Response) => {
      const auth = getAuthContext(res);
      const body = isPlainObject(req.body) ? req.body : {};
      const out = await handleAgentsExecuteTask(body, {
        orgId: auth?.orgId ?? '',
        uid: auth?.uid ?? '',
        role: auth?.role ?? 'consulta',
      });
      res.status(out.status).json(out.payload);
    }
  );

  app.post('/api/agents/chat', makeAuth(MARKET_ROLES), async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const out = await handleAgentsChat(body);
    res.status(out.status).json(out.payload);
  });

  app.post(
    '/api/agents/operate',
    makeAuth(MARKET_ROLES),
    async (req: Request, res: Response) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const out = await handleOperationalChatInterpret(body);
      res.status(out.status).json(out.payload);
    }
  );

  app.post('/api/agents/onboarding-guide', userOnlyAuth, async (req: Request, res: Response) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const verified = res.locals.verifiedUser as VerifiedUserAuthContext | undefined;
    const out = await handleOnboardingGuide(body, {
      uid: verified?.uid ?? '',
      orgId: verified?.orgId,
      mode: verified?.mode ?? 'pre_org',
    });
    res.status(out.status).json(out.payload);
  });

  // Agent documents versioning
  app.get('/api/agents/documents/status', makeAuth(ADMIN_ROLES), handleDocumentAdminStatus);
  app.get('/api/agents/documents', makeAuth(READ_ROLES), handleListAgentDocuments);
  app.get('/api/agents/documents/:docId', makeAuth(READ_ROLES), handleGetAgentDocument);
  app.get(
    '/api/agents/documents/:docId/versions',
    makeAuth(READ_ROLES),
    handleListDocumentVersions
  );
  app.post(
    '/api/agents/documents/:docId/versions',
    makeAuth(ADMIN_ROLES),
    handleSaveDocumentVersion
  );
  app.post(
    '/api/agents/documents/:docId/restore',
    makeAuth(ADMIN_ROLES),
    handleRestoreDocumentVersion
  );

  // Knowledge Library & RAG endpoints (Phase 4)
  app.get('/api/knowledge/sources', makeAuth(READ_ROLES), handleListKnowledgeSources);
  app.post('/api/knowledge/sources', makeAuth(ADMIN_ROLES), handleCreateKnowledgeSource);
  app.patch('/api/knowledge/sources/:sourceId', makeAuth(ADMIN_ROLES), handleUpdateKnowledgeSource);
  app.all('/api/knowledge/sources', makeMethodNotAllowed('GET, POST'));

  app.get('/api/knowledge/documents', makeAuth(READ_ROLES), handleListKnowledgeDocuments);
  app.get('/api/knowledge/documents/:documentId', makeAuth(READ_ROLES), handleGetKnowledgeDocument);
  app.get('/api/knowledge/documents/:documentId/signed-url', makeAuth(READ_ROLES), handleDocumentSignedUrl);
  app.post('/api/knowledge/documents/:documentId/reindex', makeAuth(ADMIN_ROLES), handleReindexDocument);
  app.delete('/api/knowledge/documents/:documentId', makeAuth(ADMIN_ROLES), handleDeleteKnowledgeDocument);

  app.post('/api/knowledge/search', makeAuth(READ_ROLES), handleKnowledgeSearch);
  app.all('/api/knowledge/search', makeMethodNotAllowed('POST'));

  app.post('/api/knowledge/crawl/run', makeAuth(ADMIN_ROLES), handleKnowledgeCrawlRun);
  app.get('/api/knowledge/crawl/status', makeAuth(ADMIN_ROLES), handleKnowledgeCrawlStatus);

  // Legal Knowledge Library & Cross-RAG endpoints (Phase 4)
  app.get('/api/legal/sources', makeAuth(READ_ROLES), handleListKnowledgeLegalSources);
  app.post('/api/legal/sources', makeAuth(ADMIN_ROLES), handleCreateKnowledgeLegalSource);
  app.patch('/api/legal/sources/:sourceId', makeAuth(ADMIN_ROLES), handleUpdateKnowledgeLegalSource);
  app.all('/api/legal/sources', makeMethodNotAllowed('GET, POST'));

  app.get('/api/legal/documents', makeAuth(READ_ROLES), handleListKnowledgeLegalDocuments);
  app.get('/api/legal/documents/:documentId', makeAuth(READ_ROLES), handleGetKnowledgeLegalDocument);
  app.get('/api/legal/documents/:documentId/versions', makeAuth(READ_ROLES), handleListLegalDocumentVersions);
  app.get('/api/legal/documents/:documentId/signed-url', makeAuth(READ_ROLES), handleLegalDocumentSignedUrl);
  app.post('/api/legal/documents/:documentId/reindex', makeAuth(ADMIN_ROLES), handleReindexLegalDocument);
  app.delete('/api/legal/documents/:documentId', makeAuth(ADMIN_ROLES), handleDeleteKnowledgeLegalDocument);

  app.post('/api/legal/search', makeAuth(READ_ROLES), handleLegalSearch);
  app.all('/api/legal/search', makeMethodNotAllowed('POST'));

  app.post('/api/legal/cross-search', makeAuth(READ_ROLES), handleLegalCrossSearch);
  app.all('/api/legal/cross-search', makeMethodNotAllowed('POST'));

  app.post('/api/legal/crawl/run', makeAuth(ADMIN_ROLES), handleLegalCrawlRun);
  app.get('/api/legal/crawl/status', makeAuth(ADMIN_ROLES), handleLegalCrawlStatus);

  // Platform super-admin chat (verifies superadmin role when admin DB is active)
  app.post('/api/platform/chat', userOnlyAuth, async (req: Request, res: Response) => {
    const verified = res.locals.verifiedUser as VerifiedUserAuthContext | undefined;
    if (!verified?.uid) {
      res.status(401).json({ error: 'Autenticação obrigatória.' });
      return;
    }
    if (isSupabaseAdminConfigured()) {
      const db = getSupabaseAdminClient();
      const { data: profile, error } = await db
        .from('user_profiles')
        .select('status, is_superadmin')
        .eq('id', verified.uid)
        .maybeSingle();
      if (error || !profile?.is_superadmin || profile.status === 'suspenso') {
        res.status(403).json({
          code: 'SUPERADMIN_REQUIRED',
          error: 'Acesso restrito a administradores da plataforma.',
        });
        return;
      }
    }
    const body = isPlainObject(req.body) ? req.body : {};
    const out = await handleAgentsChat({
      message: typeof body.message === 'string' ? body.message : '',
    });
    res.status(out.status).json(out.payload);
  });

  // Structured 404 for unknown /api/* routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      code: 'API_ROUTE_NOT_FOUND',
      error: 'Rota de API não encontrada.',
    });
  });

  if (options.attachVite) {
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
  }

  return app;
}

const isDirectEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  createApp({ attachVite: true })
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`BaseTécnica / LaudoImob rodando em http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Erro fatal ao iniciar servidor:', err);
      process.exit(1);
    });
}
