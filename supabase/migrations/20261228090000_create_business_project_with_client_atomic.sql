CREATE OR REPLACE FUNCTION public.create_business_project_with_client_atomic(
  p_org_id text,
  p_project_id text,
  p_name text,
  p_code text,
  p_description text,
  p_status text,
  p_start_date date,
  p_target_date date,
  p_owner_uid uuid,
  p_client_id text,
  p_relationship text DEFAULT 'cliente'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_superadmin()
     AND NOT public.has_org_role(p_org_id, ARRAY['owner','admin','gestor']::text[]) THEN
    RAISE EXCEPTION 'Sem permissão para criar projetos nesta organização.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.clients
    WHERE id = p_client_id AND organization_id = p_org_id
  ) THEN
    RAISE EXCEPTION 'Cliente não encontrado nesta organização.';
  END IF;
  IF char_length(btrim(COALESCE(p_name, ''))) < 2 THEN
    RAISE EXCEPTION 'O nome do projeto precisa ter ao menos dois caracteres.';
  END IF;
  INSERT INTO public.business_projects (
    id, organization_id, name, code, description, status,
    start_date, target_date, owner_uid, created_by
  ) VALUES (
    p_project_id, p_org_id, left(btrim(p_name), 180),
    NULLIF(left(btrim(COALESCE(p_code, '')), 80), ''),
    NULLIF(btrim(COALESCE(p_description, '')), ''),
    COALESCE(NULLIF(p_status, ''), 'active'),
    p_start_date, p_target_date, p_owner_uid, v_uid
  );
  INSERT INTO public.business_project_clients (
    organization_id, project_id, client_id, relationship, created_by
  ) VALUES (
    p_org_id, p_project_id, p_client_id,
    COALESCE(NULLIF(left(btrim(p_relationship), 80), ''), 'cliente'), v_uid
  );
  RETURN p_project_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_business_project_with_client_atomic(text,text,text,text,text,text,date,date,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business_project_with_client_atomic(text,text,text,text,text,text,date,date,uuid,text,text) TO authenticated;
