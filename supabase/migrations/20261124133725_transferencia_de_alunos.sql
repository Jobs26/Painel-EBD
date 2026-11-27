-- Migration aplicada no projeto Supabase (versão 20261124133725, nome transferencia_de_alunos).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Transferência de alunos entre turmas + histórico (cards "(Aluno)" do Trello).
--
-- - A troca de turma passa a ser só pelas funções abaixo (o app perde o UPDATE direto em
--   alunos.turma_id): transferir_aluno (PATCH /students/:id/transfer), definir_alunos_da_turma
--   (vincular/desvincular na edição da turma) e desvincular_aluno ("tirar da turma").
-- - Toda mudança de turma (inclusive a do cadastro) fica registrada em transferencias_alunos,
--   gravada por gatilho, para os relatórios saberem por quais turmas o aluno passou.

-- Alvo da FK composta do histórico (aluno da mesma conta).
alter table public.alunos add constraint alunos_id_usuario unique (id, usuario_id);

-- Busca de alunos por parte do nome no servidor (ilike), como em turmas.
create index alunos_nome_busca on public.alunos using gin (nome extensions.gin_trgm_ops);

-- ------------------------------------------------------------------ histórico
create table public.transferencias_alunos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  aluno_id uuid not null,
  -- null = o aluno não tinha turma (primeiro vínculo).
  turma_origem_id uuid,
  -- null = o aluno saiu da turma e ficou sem turma.
  turma_destino_id uuid,
  transferido_em timestamptz not null default now(),
  constraint transferencias_alunos_aluno_fk foreign key (aluno_id, usuario_id)
    references public.alunos (id, usuario_id) on delete cascade,
  constraint transferencias_alunos_origem_fk foreign key (turma_origem_id, usuario_id)
    references public.turmas (id, usuario_id),
  constraint transferencias_alunos_destino_fk foreign key (turma_destino_id, usuario_id)
    references public.turmas (id, usuario_id),
  constraint transferencias_alunos_mudou_de_turma check (turma_origem_id is distinct from turma_destino_id)
);

create index transferencias_alunos_aluno on public.transferencias_alunos (aluno_id, usuario_id, transferido_em desc);
create index transferencias_alunos_usuario on public.transferencias_alunos (usuario_id, transferido_em desc);
create index transferencias_alunos_origem on public.transferencias_alunos (turma_origem_id, usuario_id);
create index transferencias_alunos_destino on public.transferencias_alunos (turma_destino_id, usuario_id);

comment on table public.transferencias_alunos is 'Histórico de turmas do aluno (entradas, transferências e saídas). Gravado por gatilho; o app só lê.';

-- Grava o histórico a cada mudança de turma (cadastro com turma, transferência, saída).
create function public.registrar_transferencia_aluno()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.turma_id is not null then
      insert into public.transferencias_alunos (usuario_id, aluno_id, turma_origem_id, turma_destino_id)
      values (new.usuario_id, new.id, null, new.turma_id);
    end if;
  elsif new.turma_id is distinct from old.turma_id then
    insert into public.transferencias_alunos (usuario_id, aluno_id, turma_origem_id, turma_destino_id)
    values (new.usuario_id, new.id, old.turma_id, new.turma_id);
  end if;
  return null;
end;
$$;

create trigger alunos_registrar_transferencia
  after insert or update of turma_id on public.alunos
  for each row execute function public.registrar_transferencia_aluno();

-- Alunos que já estavam em turma: registra a entrada na data do cadastro.
insert into public.transferencias_alunos (usuario_id, aluno_id, turma_origem_id, turma_destino_id, transferido_em)
select a.usuario_id, a.id, null, a.turma_id, a.created_at
from public.alunos a
where a.turma_id is not null;

-- ------------------------------------------------------------------ PATCH /students/:id/transfer
-- Valida: aluno existe (na conta) e está ativo; turma de destino existe (na conta), está ativa
-- e é diferente da atual. Devolve o aluno atualizado e a nova turma.
create function public.transferir_aluno(p_aluno_id uuid, p_nova_turma_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aluno public.alunos;
  v_turma public.turmas;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;

  select * into v_aluno from public.alunos
  where id = p_aluno_id and usuario_id = v_usuario
  for update;
  if not found then
    raise exception 'Aluno não encontrado.' using errcode = 'P0001', hint = 'aluno_inexistente';
  end if;
  if not v_aluno.ativo then
    raise exception 'Aluno desativado: reative antes de transferir.' using errcode = 'P0001', hint = 'aluno_inativo';
  end if;

  select * into v_turma from public.turmas
  where id = p_nova_turma_id and usuario_id = v_usuario;
  if not found or not v_turma.ativa then
    raise exception 'Turma de destino inexistente ou inativa.' using errcode = 'P0001', hint = 'turma_inativa';
  end if;
  if v_aluno.turma_id is not distinct from p_nova_turma_id then
    raise exception 'O aluno já está nessa turma.' using errcode = 'P0001', hint = 'mesma_turma';
  end if;

  update public.alunos set turma_id = p_nova_turma_id
  where id = p_aluno_id
  returning * into v_aluno;

  return jsonb_build_object('aluno', to_jsonb(v_aluno), 'turma', to_jsonb(v_turma));
end;
$$;

-- ------------------------------------------------------------------ tirar o aluno da turma
create function public.desvincular_aluno(p_aluno_id uuid)
returns public.alunos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aluno public.alunos;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;

  update public.alunos set turma_id = null
  where id = p_aluno_id and usuario_id = v_usuario
  returning * into v_aluno;
  if not found then
    raise exception 'Aluno não encontrado.' using errcode = 'P0001', hint = 'aluno_inexistente';
  end if;
  return v_aluno;
end;
$$;

-- ------------------------------------------------------------------ alunos da turma (edição da turma)
-- Deixa na turma exatamente os alunos ATIVOS informados: vincula/transfere os que faltam e tira
-- os que saíram (alunos desativados mantêm o vínculo). Tudo numa transação. Devolve os alterados.
create function public.definir_alunos_da_turma(p_turma_id uuid, p_aluno_ids uuid[])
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

  -- Quem entra: o gatilho validar_turma_do_aluno exige turma ativa.
  return query
  with entrou as (
    update public.alunos a set turma_id = p_turma_id
    where a.usuario_id = v_usuario and a.ativo and a.id = any (v_ids)
      and a.turma_id is distinct from p_turma_id
    returning a.*
  )
  select * from entrou;

  -- Quem sai.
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

-- ------------------------------------------------------------------ segurança
alter table public.transferencias_alunos enable row level security;

create policy "dono le o historico de turmas" on public.transferencias_alunos for select to authenticated
  using ((select auth.uid()) = usuario_id);

revoke all on public.transferencias_alunos from anon, authenticated;
grant select on public.transferencias_alunos to authenticated;

-- A troca de turma agora é só pelas funções acima (o cadastro ainda pode nascer com turma).
revoke update (turma_id) on public.alunos from authenticated;

revoke execute on function public.registrar_transferencia_aluno() from public, anon, authenticated;
revoke execute on function public.transferir_aluno(uuid, uuid) from public, anon;
revoke execute on function public.desvincular_aluno(uuid) from public, anon;
revoke execute on function public.definir_alunos_da_turma(uuid, uuid[]) from public, anon;
grant execute on function public.transferir_aluno(uuid, uuid) to authenticated;
grant execute on function public.desvincular_aluno(uuid) to authenticated;
grant execute on function public.definir_alunos_da_turma(uuid, uuid[]) to authenticated;
