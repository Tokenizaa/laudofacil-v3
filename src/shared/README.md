# Camada Compartilhada (`src/shared/`)

Reservada para contratos, utilitários e componentes reutilizados entre múltiplos domínios sem acoplamento a uma única área funcional:

- `types/`: tipos e enums transversais (`src/types/domain.ts` como referência atual)
- `utils/`: formatação, validações, cálculos puros e mensagens ao usuário
- `data/`: catálogos e fixtures determinísticas
- `state/`: helpers de estado compartilhado e sincronização de eventos
- `components/`: primitivas visuais (`src/components/ui/DesignSystem.tsx` como referência atual)
