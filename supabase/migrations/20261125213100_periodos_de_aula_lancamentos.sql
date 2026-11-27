-- Aplicada pela usuária no SQL Editor do Supabase em 2026-11-25 (fora do histórico do MCP: o apply_migration voltava recusado).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Períodos de aulas (parte 2): recria salvar_relatorio_da_aula (PUT /lessons/:id/reports) lendo
-- periodos_aula no lugar de trimestres. O "delete from relatorios_turma" abaixo NÃO é novo: é o
-- mesmo de hoje, que remove o lançamento de uma turma quando os campos dela ficam vazios.

create or replace function public.salvar_relatorio_da_aula(p_aula_id uuid, p_lancamentos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aula public.aulas;
  v_status text;
  v_item jsonb;
  v_turma public.turmas;
  v_relatorio uuid;
  v_presentes uuid[];
  v_visitantes integer;
  v_biblias integer;
  v_revistas integer;
  v_oferta numeric;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  select * into v_aula from public.aulas a where a.id = p_aula_id and a.usuario_id = v_usuario for update;
  if not found then
    raise exception 'Aula não encontrada.' using errcode = 'P0001', hint = 'aula_inexistente';
  end if;
  select p.status into v_status from public.periodos_aula p where p.id = v_aula.periodo_id for share;
  if v_status = 'fechado' then
    raise exception 'Período fechado: os lançamentos só podem ser consultados.'
      using errcode = '42501', hint = 'periodo_fechado';
  end if;
  if jsonb_typeof(coalesce(p_lancamentos, '[]'::jsonb)) <> 'array' then
    raise exception 'Dados inválidos.' using errcode = 'P0001', hint = 'dados_invalidos';
  end if;

  for v_item in select e from jsonb_array_elements(coalesce(p_lancamentos, '[]'::jsonb)) as e loop
    select * into v_turma from public.turmas t
    where t.id = (v_item ->> 'turma_id')::uuid and t.usuario_id = v_usuario;
    if not found then
      raise exception 'Turma não encontrada.' using errcode = 'P0001', hint = 'turma_inexistente';
    end if;

    if coalesce((v_item ->> 'remover')::boolean, false) then
      delete from public.relatorios_turma r where r.aula_id = v_aula.id and r.turma_id = v_turma.id;
      continue;
    end if;

    v_visitantes := coalesce((v_item ->> 'visitantes')::integer, 0);
    v_biblias := coalesce((v_item ->> 'biblias')::integer, 0);
    v_revistas := coalesce((v_item ->> 'revistas')::integer, 0);
    v_oferta := round(coalesce((v_item ->> 'oferta')::numeric, 0), 2);
    if v_visitantes < 0 or v_biblias < 0 or v_revistas < 0 or v_oferta < 0 then
      raise exception 'Os valores não podem ser negativos.' using errcode = 'P0001', hint = 'valor_negativo';
    end if;
    if v_oferta > 99999999.99 then
      raise exception 'Valor de oferta inválido.' using errcode = 'P0001', hint = 'valor_invalido';
    end if;
    select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_presentes
    from jsonb_array_elements_text(coalesce(v_item -> 'presentes', '[]'::jsonb)) as x;

    select r.id into v_relatorio from public.relatorios_turma r
    where r.aula_id = v_aula.id and r.turma_id = v_turma.id;

    if v_relatorio is null then
      if not v_turma.ativa then
        raise exception 'Turma desativada não recebe lançamento novo.'
          using errcode = 'P0001', hint = 'turma_inativa';
      end if;
      insert into public.relatorios_turma (usuario_id, aula_id, turma_id, matriculados)
      values (v_usuario, v_aula.id, v_turma.id,
              (select count(*) from public.alunos al where al.turma_id = v_turma.id and al.ativo))
      returning id into v_relatorio;
      insert into public.presencas (relatorio_id, aluno_id, usuario_id)
      select v_relatorio, al.id, v_usuario
      from public.alunos al
      where al.turma_id = v_turma.id and al.ativo;
    end if;

    if exists (
      select 1 from unnest(v_presentes) as pid
      where not exists (select 1 from public.presencas p where p.relatorio_id = v_relatorio and p.aluno_id = pid)
    ) then
      raise exception 'Há aluno marcado que não está na chamada desta turma. Atualize a tela e tente de novo.'
        using errcode = 'P0001', hint = 'aluno_fora_da_chamada';
    end if;

    update public.presencas p
    set presente = (p.aluno_id = any (v_presentes))
    where p.relatorio_id = v_relatorio and p.presente is distinct from (p.aluno_id = any (v_presentes));

    update public.relatorios_turma r
    set presentes = (select count(*) from public.presencas p where p.relatorio_id = v_relatorio and p.presente),
        visitantes = v_visitantes,
        biblias = v_biblias,
        revistas = v_revistas,
        oferta = v_oferta
    where r.id = v_relatorio;
  end loop;

  return public.relatorio_da_aula(p_aula_id);
end;
$$;
