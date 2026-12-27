# Fase 5 — Homologação, Segurança e Prontidão para Produção

## 1. Resumo Executivo

A Fase 5 consolidou a camada de segurança, observabilidade e verificações automatizadas da plataforma reconstruída, preservando o banco Supabase existente e mantendo o comportamento seguro em ausência de credenciais administrativas.

## 2. Endurecimentos e Controles Verificados

- **Cabeçalhos de segurança HTTP** aplicados em todas as respostas (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-DNS-Prefetch-Control: off`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`).
  - `X-Frame-Options` foi deliberadamente omitido para preservar o funcionamento no iframe de preview.
- **Proteção de rotas administrativas e de plataforma**:
  - `POST /api/platform/chat` exige usuário autenticado e, com Supabase administrativo conectado, valida `user_profiles.is_superadmin` e `status !== 'suspenso'`.
  - `POST /api/agents/onboarding-guide` corrigido para ler `res.locals.verifiedUser` corretamente (orgId e modo `pre_org`).
  - Todas as rotas `/api/knowledge/*` e `/api/legal/*` exigem autenticação e RBAC (`READ_ROLES` para leitura/busca, `ADMIN_ROLES` para criação, atualização, exclusão, reindexação e coleta).
- **Validação de entrada e proteção contra requisições externas indevidas**:
  - `validateSafeOutboundHttpsUrl` aplicado na criação e atualização de fontes técnicas e jurídicas (bloqueia HTTP, localhost, IPs privados e metadata endpoints).
  - `isValidEntityId` aplicado em `sourceId`, `documentId` e `run_id`.
  - Limites numéricos aplicados em `limit`, `offset`, `top_k`, `legal_top_k`, `technical_top_k`, `batch_limit` e tamanho de `query` (máximo 1.000 caracteres).
  - Validação de payload ocorre antes da checagem de conectividade do backend (`400` para payload inválido, `503` estruturado para backend não configurado).
- **Higiene de memória**:
  - `pruneAutoSearchRuns()` limita o mapa em memória de execuções de pesquisa automática (TTL de 30 min e teto de 500 registros).
- **Higiene de código cliente**:
  - Varredura em `src/` e `server.ts` sem uso de injeção HTML bruta, `eval`, `new Function`, CORS curinga ou chaves privadas expostas ao bundle cliente.

## 3. Endpoints de Saúde e Prontidão

- `GET /api/health`: liveness check público com status e indicadores booleanos de configuração (sem segredos).
- `GET /api/health/ready`: readiness check das dependências (`200` quando pronto, `503` quando alguma dependência obrigatória não está disponível).
- `GET /api/health/integrations`: diagnóstico detalhado de integrações restrito a administradores (`401` sem autenticação, `403` sem permissão administrativa).

## 4. Testes Automatizados da Fase 4 e 5

Arquivo criado: `src/__tests__/phase4And5SecurityAndKnowledge.test.ts` cobrindo:
- Cabeçalhos de segurança HTTP e ausência de `X-Frame-Options`.
- Respostas de `/api/health`, `/api/health/ready` e RBAC de `/api/health/integrations`.
- Autenticação obrigatória (`401`) e RBAC (`403`) em `/api/knowledge/*` e `/api/legal/*`.
- Bloqueio de URLs inseguras (`400 INVALID_SOURCE_URL`) na criação de fontes.
- Validação de `documentId` e `run_id` inválidos (`400`).
- Validação de consulta vazia/excedida (`400`) em `/api/knowledge/search` e `/api/legal/cross-search`.
- Resposta graciosa (`503`) quando Supabase administrativo não está configurado.
- Proteção de método HTTP (`405`) em endpoints de busca.

## 5. Checklist de Homologação Externa e Deploy (Fora deste Contêiner)

As validações abaixo exigem credenciais e acessos externos não presentes neste ambiente:

1. **Supabase (`feokrnmcqfgumlhqdaov`)**:
   - Definir `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no ambiente de homologação/produção.
   - Validar políticas RLS, buckets privados (`knowledge-documents` e anexos de dossiê) e execução de consultas/escritas reais com contas de cada papel (`owner`, `admin`, `revisor`, `perito`, `colaborador`).
2. **Provedores de IA**:
   - Configurar `NVIDIA_API_KEY` e/ou `GEMINI_API_KEY` e executar teste ponta a ponta no painel de Inteligência e no `ContextualAssistantCard`.
3. **Acervo RAG**:
   - Cadastrar fontes oficiais HTTPS, executar ingestão inicial e confirmar indexação e busca cruzada em `/conhecimento/biblioteca`.
4. **CI/CD, Repositório e Hosting**:
   - Executar pipeline completo (`npm ci`, `npm run lint`, `npm test`, `npm run build`) no GitHub e publicar via plataforma de hospedagem (ex.: Vercel / Cloud Run) com variáveis configuradas.
   - Configurar monitoramento externo sobre `/api/health` e `/api/health/ready`.
5. **Pendências pré-existentes no repositório**:
   - Restaurar arquivos ausentes neste snapshot (`docs/agent-workspaces/` e `public/robots.txt`) caso desejado para zerar os testes documentais/estáticos legados.
