/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AcademiaView } from './domains/academia/AcademiaView';
import { AdministracaoView } from './domains/administracao/AdministracaoView';
import { ConhecimentoView } from './domains/conhecimento/ConhecimentoView';
import { IAView } from './domains/ia/IAView';
import { OnboardingView } from './domains/onboarding/OnboardingView';
import { OperacaoView } from './domains/operacao/OperacaoView';
import { AppShell } from './shared/components/AppShell';
import { AppProvider, useApp } from './shared/state/AppContext';

function DomainRouter() {
  const { route } = useApp();

  switch (route) {
    case 'operacao':
      return <OperacaoView />;
    case 'conhecimento':
      return <ConhecimentoView />;
    case 'ia':
      return <IAView />;
    case 'administracao':
      return <AdministracaoView />;
    case 'academia':
      return <AcademiaView />;
    case 'onboarding':
      return <OnboardingView />;
    default:
      return <OperacaoView />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <DomainRouter />
      </AppShell>
    </AppProvider>
  );
}
