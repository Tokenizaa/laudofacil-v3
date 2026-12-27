import { getAccessToken } from '../../lib/supabase';

export interface KnowledgeSourceSummary {
  id: string;
  nome: string;
  instituicao: string;
  url: string;
  categoria: string;
  situacao?: string;
  ultima_coleta?: string | null;
}

export interface KnowledgeDocumentSummary {
  id: string;
  source_id: string;
  titulo: string;
  instituicao?: string | null;
  tipo_documental?: string | null;
  assunto_tecnico?: string | null;
  status_processamento?: string | null;
  url_original?: string | null;
}

export interface KnowledgeSearchHit {
  chunkId?: string;
  documentId?: string;
  titulo?: string;
  instituicao?: string;
  score?: number;
  snippet?: string;
  content?: string;
  url_original?: string;
  pagina?: number | null;
  tipo?: 'tecnico' | 'juridico';
}

export interface KnowledgeApiResult<T> {
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  data?: T;
}

async function authedJsonFetch<T>(
  orgId: string,
  path: string,
  init: RequestInit = {},
): Promise<KnowledgeApiResult<T>> {
  try {
    const token = await getAccessToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        code: 'AUTH_REQUIRED',
        error: 'Faça login para consultar a base documental.',
      };
    }

    const res = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'x-org-id': orgId,
        ...(init.headers ?? {}),
      },
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: typeof json.code === 'string' ? json.code : undefined,
        error:
          typeof json.error === 'string'
            ? json.error
            : 'Não foi possível concluir a consulta à biblioteca.',
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Falha de comunicação com o servidor.',
    };
  }
}

export function fetchKnowledgeSources(orgId: string) {
  return authedJsonFetch<{ count: number; sources: KnowledgeSourceSummary[] }>(
    orgId,
    `/api/knowledge/sources?orgId=${encodeURIComponent(orgId)}&limit=50`,
  );
}

export function fetchKnowledgeDocuments(orgId: string, search?: string) {
  const qs = new URLSearchParams({ orgId, limit: '50' });
  if (search?.trim()) qs.set('search', search.trim());
  return authedJsonFetch<{ count: number; documents: KnowledgeDocumentSummary[] }>(
    orgId,
    `/api/knowledge/documents?${qs.toString()}`,
  );
}

export function createKnowledgeSourceClient(
  orgId: string,
  payload: {
    nome: string;
    instituicao: string;
    url: string;
    categoria: string;
    tipo_fonte?: string;
  },
) {
  return authedJsonFetch<{ source: KnowledgeSourceSummary }>(orgId, '/api/knowledge/sources', {
    method: 'POST',
    body: JSON.stringify({ orgId, ...payload }),
  });
}

export function searchTechnicalKnowledge(orgId: string, query: string, topK = 8) {
  return authedJsonFetch<{
    results?: KnowledgeSearchHit[];
    chunks?: KnowledgeSearchHit[];
    count?: number;
  }>(orgId, '/api/knowledge/search', {
    method: 'POST',
    body: JSON.stringify({ orgId, query, top_k: topK }),
  });
}

export function fetchLegalSources(orgId: string) {
  return authedJsonFetch<{ count: number; sources: KnowledgeSourceSummary[] }>(
    orgId,
    `/api/legal/sources?orgId=${encodeURIComponent(orgId)}&limit=50`,
  );
}

export function fetchLegalDocuments(orgId: string, search?: string) {
  const qs = new URLSearchParams({ orgId, limit: '50' });
  if (search?.trim()) qs.set('search', search.trim());
  return authedJsonFetch<{ count: number; documents: KnowledgeDocumentSummary[] }>(
    orgId,
    `/api/legal/documents?${qs.toString()}`,
  );
}

export function searchCrossLegalTechnical(orgId: string, query: string, topK = 8) {
  return authedJsonFetch<{
    legal?: KnowledgeSearchHit[];
    technical?: KnowledgeSearchHit[];
    results?: KnowledgeSearchHit[];
  }>(orgId, '/api/legal/cross-search', {
    method: 'POST',
    body: JSON.stringify({ orgId, query, top_k: topK }),
  });
}
