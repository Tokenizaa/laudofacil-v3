import { logAudit } from '../../lib/dataService';
import { camelToRow, rowToCamel } from '../../lib/dbMappers';
import {
  getSupabaseClient,
  handleSupabaseError,
  OperationType,
} from '../../lib/supabase';
import type { BusinessProject } from '../../types/domain';
import type { ProjectClientLink } from './operacaoModel';

const DATE_COLUMNS = new Set(['start_date', 'target_date']);

function makeProjectId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
  return `bpr_${rand}`;
}

async function requireAuthUid(): Promise<string> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new Error('Sessão expirada. Faça login novamente para continuar.');
  }
  return data.user.id;
}

export async function listBusinessProjects(orgId: string): Promise<BusinessProject[]> {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('business_projects')
      .select('*')
      .eq('organization_id', orgId)
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row) => rowToCamel<BusinessProject>(row as Record<string, unknown>));
  } catch (err) {
    handleSupabaseError(err, OperationType.LIST, `business_projects?org=${orgId}`);
  }
}

export async function listProjectClientLinks(orgId: string): Promise<ProjectClientLink[]> {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('business_project_clients')
      .select('organization_id, project_id, client_id, relationship')
      .eq('organization_id', orgId);
    if (error) throw error;
    return (data ?? []).map((row) => rowToCamel<ProjectClientLink>(row as Record<string, unknown>));
  } catch (err) {
    handleSupabaseError(err, OperationType.LIST, `business_project_clients?org=${orgId}`);
  }
}

export interface SaveBusinessProjectInput {
  name: string;
  code?: string;
  description?: string;
  status?: BusinessProject['status'];
  startDate?: string;
  targetDate?: string;
  ownerUid?: string;
}

export async function saveBusinessProject(
  orgId: string,
  input: SaveBusinessProjectInput,
  existingId?: string,
): Promise<string> {
  const uid = await requireAuthUid();
  const id = existingId || makeProjectId();
  try {
    const client = getSupabaseClient();
    const row = camelToRow(
      {
        name: input.name.trim(),
        code: input.code?.trim() || undefined,
        description: input.description?.trim() || undefined,
        status: input.status ?? 'active',
        startDate: input.startDate ?? '',
        targetDate: input.targetDate ?? '',
        ownerUid: input.ownerUid || undefined,
      },
      { dateKeys: DATE_COLUMNS },
    );

    if (existingId) {
      const { error } = await client
        .from('business_projects')
        .update({ ...row, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('organization_id', orgId);
      if (error) throw error;
      await logAudit(orgId, 'update', 'business_project', id, `Projeto "${input.name}" atualizado.`);
    } else {
      const { error } = await client.from('business_projects').insert({
        id,
        organization_id: orgId,
        code: input.code?.trim() || `PRJ-${String(Date.now()).slice(-5)}`,
        created_by: uid,
        ...row,
      });
      if (error) throw error;
      await logAudit(orgId, 'create', 'business_project', id, `Projeto "${input.name}" aberto.`);
    }
    return id;
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `business_projects/${id}`);
  }
}

export async function createBusinessProjectWithClient(
  orgId: string,
  input: SaveBusinessProjectInput,
  clientId: string,
  relationship = 'cliente',
): Promise<string> {
  if (!clientId.trim()) throw new Error('Selecione um cliente para vincular ao projeto.');
  const uid = await requireAuthUid();
  const id = makeProjectId();
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.rpc('create_business_project_with_client_atomic', {
      p_org_id: orgId,
      p_project_id: id,
      p_name: input.name.trim(),
      p_code: input.code?.trim() || null,
      p_description: input.description?.trim() || null,
      p_status: input.status ?? 'active',
      p_start_date: input.startDate || null,
      p_target_date: input.targetDate || null,
      p_owner_uid: input.ownerUid || null,
      p_client_id: clientId,
      p_relationship: relationship,
    });
    if (error) throw error;
    await logAudit(orgId, 'create', 'business_project', id, `Projeto "${input.name}" aberto e vinculado ao cliente na mesma transação.`);
    return String(data || id);
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `business_projects/${id}`);
  }
}

export async function updateBusinessProjectStatus(
  orgId: string,
  projectId: string,
  status: BusinessProject['status'],
): Promise<void> {
  try {
    const client = getSupabaseClient();
    const { error } = await client
      .from('business_projects')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', projectId)
      .eq('organization_id', orgId);
    if (error) throw error;
    await logAudit(orgId, 'update', 'business_project', projectId, `Situação do projeto alterada para ${status}.`);
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `business_projects/${projectId}`);
  }
}

export async function linkClientToProject(
  orgId: string,
  projectId: string,
  clientId: string,
  relationship = 'cliente',
): Promise<void> {
  const uid = await requireAuthUid();
  try {
    const client = getSupabaseClient();
    const { error } = await client.from('business_project_clients').upsert(
      {
        organization_id: orgId,
        project_id: projectId,
        client_id: clientId,
        relationship,
        created_by: uid,
      },
      { onConflict: 'project_id,client_id' },
    );
    if (error) throw error;
    await logAudit(orgId, 'link', 'business_project_client', `${projectId}:${clientId}`, 'Cliente vinculado ao projeto.');
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `business_project_clients/${projectId}`);
  }
}

export async function unlinkClientFromProject(
  orgId: string,
  projectId: string,
  clientId: string,
): Promise<void> {
  try {
    const client = getSupabaseClient();
    const { error } = await client
      .from('business_project_clients')
      .delete()
      .eq('organization_id', orgId)
      .eq('project_id', projectId)
      .eq('client_id', clientId);
    if (error) throw error;
    await logAudit(orgId, 'unlink', 'business_project_client', `${projectId}:${clientId}`, 'Cliente desvinculado do projeto.');
  } catch (err) {
    handleSupabaseError(err, OperationType.DELETE, `business_project_clients/${projectId}`);
  }
}
