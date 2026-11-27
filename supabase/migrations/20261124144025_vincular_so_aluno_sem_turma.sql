-- Migration aplicada no projeto Supabase (versão 20261124144025, nome vincular_so_aluno_sem_turma).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Vincular (marcar alunos na turma) só vale para aluno SEM turma; quem já está em outra turma
-- muda pela transferência (transferir_aluno). Mesma assinatura: grants mantidos.
create or replace function public.definir_alunos_da_turma(p_turma_id uuid, p_aluno_ids uuid[])
returns setof public.alunos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_ids uuid[] := coalesce(p_aluno_ids, '{}');
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.turmas t where t.id = p_turma_id and t.usuario_id = v_usuario) then
    raise exception 'Turma não encontrada.' using errcode = 'P0001', hint = 'turma_inexistente';
  end if;
  if exists (
    select 1 from public.alunos a
    where a.usuario_id = v_usuario and a.ativo and a.id = any (v_ids)
      and a.turma_id is not null and a.turma_id <> p_turma_id
  ) then
    raise exception 'Aluno já está em outra turma: para mudar de turma, use "Transferir aluno".'
      using errcode = 'P0001', hint = 'aluno_em_outra_turma';
  end if;

  -- Quem entra (só alunos sem turma): o gatilho validar_turma_do_aluno exige turma ativa.
  return query
  with entrou as (
    update public.alunos a set turma_id = p_turma_id
    where a.usuario_id = v_usuario and a.ativo and a.id = any (v_ids)
      and a.turma_id is null
    returning a.*
  )
  select * from entrou;

  -- Quem sai (fica sem turma).
  return query
  with saiu as (
    update public.alunos a set turma_id = null
    where a.usuario_id = v_usuario and a.ativo and a.turma_id = p_turma_id
      and not (a.id = any (v_ids))
    returning a.*
  )
  select * from saiu;
end;
$$;
