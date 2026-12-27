import { ArrowLeft, Save } from 'lucide-react';
import { useState } from 'react';
import {
  AlertBanner,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui/DesignSystem';
import { saveClient } from '../../lib/dataService';
import { buildDomainPath } from '../../lib/domainRoutes';
import { toUserFriendlyError } from '../../lib/userMessages';
import { BRAZILIAN_STATES } from '../../types/domain';

interface ClienteFormPageProps {
  orgId: string;
  canWrite: boolean;
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
}

export function ClienteFormPage({
  orgId,
  canWrite,
  onNavigate,
  onRefresh,
}: ClienteFormPageProps) {
  const [form, setForm] = useState({
    type: 'PF' as 'PF' | 'PJ',
    name: '',
    document: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: 'SP',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canWrite) {
    return (
      <div className="space-y-4">
        <PageHeader title="Novo cliente" />
        <AlertBanner tone="warning">
          Seu papel atual não possui permissão para cadastrar clientes nesta organização.
        </AlertBanner>
        <Button
          variant="secondary"
          onClick={() => onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_clients' }))}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para clientes
        </Button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError('Informe o nome completo ou razão social do cliente.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await saveClient(orgId, {
        type: form.type,
        name: form.name.trim(),
        document: form.document.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state || undefined,
        notes: form.notes.trim() || undefined,
      });
      await onRefresh();
      onNavigate(
        buildDomainPath({
          domain: 'operacao',
          kind: 'operacao_client_detail',
          clientId: id,
        }),
      );
    } catch (err) {
      setError(toUserFriendlyError(err, 'Não foi possível salvar o cliente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Novo cliente"
        description="Cadastre o contratante para abrir projetos e vincular imóveis, trabalhos técnicos e documentos."
        actions={
          <Button
            variant="secondary"
            onClick={() => onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_clients' }))}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Cancelar
          </Button>
        }
      />

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <AlertBanner tone="error">{error}</AlertBanner>}

          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Tipo de pessoa" htmlFor="cli-type" required>
              <Select
                id="cli-type"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as 'PF' | 'PJ' }))}
              >
                <option value="PF">Pessoa Física (PF)</option>
                <option value="PJ">Pessoa Jurídica (PJ)</option>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field
                label={form.type === 'PF' ? 'Nome completo' : 'Razão social / nome fantasia'}
                htmlFor="cli-name"
                required
              >
                <Input
                  id="cli-name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder={form.type === 'PF' ? 'Ex.: João da Silva' : 'Ex.: Construtora Horizonte Ltda.'}
                  required
                />
              </Field>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={form.type === 'PF' ? 'CPF' : 'CNPJ'} htmlFor="cli-doc">
              <Input
                id="cli-doc"
                value={form.document}
                onChange={(e) => setForm((f) => ({ ...f, document: e.target.value }))}
                placeholder={form.type === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
              />
            </Field>
            <Field label="Telefone / WhatsApp" htmlFor="cli-phone">
              <Input
                id="cli-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="(11) 99999-9999"
              />
            </Field>
          </div>

          <Field label="E-mail de contato" htmlFor="cli-email">
            <Input
              id="cli-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="contato@empresa.com.br"
            />
          </Field>

          <Field label="Endereço" htmlFor="cli-address">
            <Input
              id="cli-address"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="Logradouro, número e bairro"
            />
          </Field>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Field label="Cidade" htmlFor="cli-city">
                <Input
                  id="cli-city"
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="UF" htmlFor="cli-state">
              <Select
                id="cli-state"
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              >
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Observações internas" htmlFor="cli-notes">
            <Textarea
              id="cli-notes"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Condições comerciais, contato técnico preferencial ou histórico relevante."
            />
          </Field>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => onNavigate(buildDomainPath({ domain: 'operacao', kind: 'operacao_clients' }))}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Salvando...' : 'Salvar cliente'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
