import type { Server } from 'http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server';
import type { MemberRole } from '../types/domain';

const TEST_TOKENS: Record<string, { uid: string; email: string; role: MemberRole; orgId: string }> = {
  tok_admin: { uid: 'uid_admin', email: 'admin@test.local', role: 'admin', orgId: 'org_1' },
  tok_perito: { uid: 'uid_per', email: 'perito@test.local', role: 'perito', orgId: 'org_1' },
  tok_colab: { uid: 'uid_col', email: 'colab@test.local', role: 'colaborador', orgId: 'org_1' },
};

let server: Server;
let baseUrl: string;

function authHeaders(token: string, orgId = 'org_1'): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'x-org-id': orgId,
    'Content-Type': 'application/json',
  };
}

beforeAll(async () => {
  const app = await createApp({
    attachVite: false,
    verifyToken: async (idToken) => {
      const entry = TEST_TOKENS[idToken];
      if (!entry) throw new Error('Invalid token');
      return { uid: entry.uid, email: entry.email, emailVerified: true, idToken };
    },
    lookupMember: async ({ orgId, uid }) => {
      const entry = Object.values(TEST_TOKENS).find((t) => t.uid === uid);
      if (!entry || entry.orgId !== orgId) {
        return { ok: false, status: 403, error: 'Sem vínculo ativo com esta organização.' };
      }
      return { ok: true, role: entry.role };
    },
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Phase 4 & 5 — Security headers and health endpoints', () => {
  it('sets baseline security headers without blocking iframe preview', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('x-dns-prefetch-control')).toBe('off');
    expect(res.headers.get('permissions-policy')).toContain('camera=()');
    expect(res.headers.get('x-frame-options')).toBeNull();
  });

  it('returns public liveness status without leaking secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    const serialized = JSON.stringify(body).toLowerCase();
    expect(serialized).not.toContain('service_role_key');
    expect(serialized).not.toContain('secret');
    expect(serialized).not.toContain('token');
  });

  it('returns readiness payload with dependency checks', async () => {
    const res = await fetch(`${baseUrl}/api/health/ready`);
    expect([200, 503]).toContain(res.status);
    const body = (await res.json()) as { status: string; dependencies: unknown[] };
    expect(typeof body.status).toBe('string');
    expect(Array.isArray(body.dependencies)).toBe(true);
  });

  it('protects /api/health/integrations with auth and admin RBAC', async () => {
    const unauth = await fetch(`${baseUrl}/api/health/integrations`);
    expect(unauth.status).toBe(401);

    const nonAdmin = await fetch(`${baseUrl}/api/health/integrations`, {
      headers: authHeaders('tok_perito'),
    });
    expect(nonAdmin.status).toBe(403);

    const admin = await fetch(`${baseUrl}/api/health/integrations`, {
      headers: authHeaders('tok_admin'),
    });
    expect(admin.status).toBe(200);
  });
});

describe('Phase 4 & 5 — Knowledge & Legal RAG authentication, RBAC and validation', () => {
  it('rejects unauthenticated requests to knowledge and legal endpoints', async () => {
    const r1 = await fetch(`${baseUrl}/api/knowledge/sources`);
    const r2 = await fetch(`${baseUrl}/api/knowledge/search`, { method: 'POST' });
    const r3 = await fetch(`${baseUrl}/api/legal/sources`);
    const r4 = await fetch(`${baseUrl}/api/legal/cross-search`, { method: 'POST' });
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('enforces admin-only RBAC on write and crawl operations', async () => {
    const createSource = await fetch(`${baseUrl}/api/knowledge/sources`, {
      method: 'POST',
      headers: authHeaders('tok_colab'),
      body: JSON.stringify({
        nome: 'Fonte Teste',
        instituicao: 'ABNT',
        url: 'https://www.abnt.org.br/',
      }),
    });
    expect(createSource.status).toBe(403);

    const runCrawl = await fetch(`${baseUrl}/api/knowledge/crawl/run`, {
      method: 'POST',
      headers: authHeaders('tok_perito'),
      body: JSON.stringify({ source_id: 'src_123' }),
    });
    expect(runCrawl.status).toBe(403);
  });

  it('blocks unsafe or non-HTTPS source URLs against SSRF', async () => {
    const unsafeUrls = [
      'http://127.0.0.1/secret',
      'https://localhost/admin',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.1/internal',
    ];

    for (const url of unsafeUrls) {
      const res = await fetch(`${baseUrl}/api/knowledge/sources`, {
        method: 'POST',
        headers: authHeaders('tok_admin'),
        body: JSON.stringify({ nome: 'Unsafe', instituicao: 'Test', url }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe('INVALID_SOURCE_URL');
    }
  });

  it('rejects invalid entity IDs and crawl run IDs', async () => {
    const badDoc = await fetch(`${baseUrl}/api/knowledge/documents/bad..id`, {
      headers: authHeaders('tok_admin'),
    });
    expect(badDoc.status).toBe(400);

    const badRun = await fetch(`${baseUrl}/api/knowledge/crawl/status?run_id=bad..run`, {
      headers: authHeaders('tok_admin'),
    });
    expect(badRun.status).toBe(400);

    const badLegalRun = await fetch(`${baseUrl}/api/legal/crawl/status?run_id=bad..run`, {
      headers: authHeaders('tok_admin'),
    });
    expect(badLegalRun.status).toBe(400);
  });

  it('validates search query bounds before backend lookup', async () => {
    const empty = await fetch(`${baseUrl}/api/legal/cross-search`, {
      method: 'POST',
      headers: authHeaders('tok_admin'),
      body: JSON.stringify({ query: '   ' }),
    });
    expect(empty.status).toBe(400);

    const tooLong = await fetch(`${baseUrl}/api/knowledge/search`, {
      method: 'POST',
      headers: authHeaders('tok_admin'),
      body: JSON.stringify({ query: 'a'.repeat(1001) }),
    });
    expect(tooLong.status).toBe(400);
  });

  it('returns structured 503 when Supabase admin backend is unconfigured', async () => {
    const sources = await fetch(`${baseUrl}/api/knowledge/sources`, {
      headers: authHeaders('tok_admin'),
    });
    expect(sources.status).toBe(503);
    const sBody = (await sources.json()) as { code?: string };
    expect(sBody.code).toBe('KNOWLEDGE_BACKEND_UNCONFIGURED');

    const cross = await fetch(`${baseUrl}/api/legal/cross-search`, {
      method: 'POST',
      headers: authHeaders('tok_admin'),
      body: JSON.stringify({ query: 'NBR 14653' }),
    });
    expect(cross.status).toBe(503);
    const cBody = (await cross.json()) as { code?: string };
    expect(cBody.code).toBe('LEGAL_KNOWLEDGE_BACKEND_UNCONFIGURED');
  });

  it('returns 405 on unsupported HTTP methods for search routes', async () => {
    const r1 = await fetch(`${baseUrl}/api/knowledge/search`, {
      method: 'GET',
      headers: authHeaders('tok_admin'),
    });
    expect(r1.status).toBe(405);

    const r2 = await fetch(`${baseUrl}/api/legal/cross-search`, {
      method: 'GET',
      headers: authHeaders('tok_admin'),
    });
    expect(r2.status).toBe(405);
  });
});
