# Camada de Infraestrutura (`src/infrastructure/`)

Reservada para adaptadores externos, persistência e serviços de borda isolados da regra de negócio:

- `supabase/`: cliente, autenticação, sessões e mapeamento de consultas (`src/lib/supabase.ts` e `src/lib/dataService.ts` como referências atuais)
- Sincronização offline local (`src/lib/offlineSync.ts` e `src/lib/offlineSyncWorker.ts`)
- Proxy e endpoints Express (`server.ts` e `src/server/*`)
- Exportação documental, geocodificação e integrações de provedores
