import { createApp } from '../server.ts';

// Reuse one Express application per serverless instance (warm invocations).
let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: any, res: any): Promise<void> {
  try {
    appPromise ??= createApp({ attachVite: false });
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    // Allow a later invocation to retry initialization after a transient failure.
    appPromise = undefined;
    console.error('Falha ao inicializar a API do Laudo Fácil:', error instanceof Error ? error.message : 'erro desconhecido');
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ code: 'API_INITIALIZATION_FAILED', error: 'Não foi possível inicializar a API. Tente novamente.' }));
    }
  }
}
