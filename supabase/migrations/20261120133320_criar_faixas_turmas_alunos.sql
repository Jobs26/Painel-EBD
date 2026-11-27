-- Migration aplicada no projeto Supabase (versão 20261120133320, nome criar_faixas_turmas_alunos).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Faixas etárias, turmas (classes) e alunos do Painel EBD.
-- Cada conta é dona dos próprios cadastros (usuario_id = auth.uid(), garantido por RLS).

create extension if not exists pg_trgm with schema extensions;

-- ------------------------------------------------------------------ faixas_etarias
create table public.faixas_etarias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nome text not null
    constraint faixas_etarias_nome_tamanho check (char_length(btrim(nome)) between 2 and 40),
  idade_minima smallint
    constraint faixas_etarias_idade_minima_valida check (idade_minima between 0 and 120),
  idade_maxima smallint
    constraint faixas_etarias_idade_maxima_valida check (idade_maxima between 0 and 120),
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint faixas_etarias_intervalo_valido check (idade_minima is null or idade_maxima is null or idade_minima <= idade_maxima),
  -- Alvo da FK composta de turmas: a turma só usa faixa da mesma conta.
  constraint faixas_etarias_id_usuario unique (id, usuario_id)
);

create unique index faixas_etarias_nome_unico on public.faixas_etarias (usuario_id, lower(btrim(nome)));

comment on table public.faixas_etarias is 'Faixas etárias das turmas (ex.: Crianças 3–11). Gerenciadas no Perfil; inativa = some do cadastro de turmas.';

-- ------------------------------------------------------------------ turmas
create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nome text not null
    constraint turmas_nome_tamanho check (char_length(btrim(nome)) between 1 and 40),
  faixa_etaria_id uuid not null,
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Sem ON DELETE: faixa com turmas não pode ser excluída (só desativada).
  constraint turmas_faixa_etaria_fk foreign key (faixa_etaria_id, usuario_id)
    references public.faixas_etarias (id, usuario_id),
  constraint turmas_id_usuario unique (id, usuario_id)
);

create unique index turmas_nome_unico on public.turmas (usuario_id, lower(btrim(nome)));
create index turmas_usuario_ativa on public.turmas (usuario_id, ativa);
create index turmas_nome_busca on public.turmas using gin (nome extensions.gin_trgm_ops);
create index turmas_faixa_etaria on public.turmas (faixa_etaria_id);

comment on table public.turmas is 'Turmas/classes da EBD. Desativar = soft delete (ativa = false); não há exclusão física.';

-- ------------------------------------------------------------------ alunos
create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nome text not null
    constraint alunos_nome_tamanho check (char_length(btrim(nome)) between 1 and 80),
  idade smallint
    constraint alunos_idade_valida check (idade between 0 and 120),
  telefone text not null default ''
    constraint alunos_telefone_formato check (telefone = '' or regexp_replace(telefone, '\D', '', 'g') ~ '^\d{10,11}$'),
  data_nascimento date
    constraint alunos_nascimento_valido check (data_nascimento >= date '1900-01-01' and data_nascimento <= current_date),
  -- Um aluno pertence a no máximo uma turma (da mesma conta).
  turma_id uuid,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint alunos_turma_fk foreign key (turma_id, usuario_id)
    references public.turmas (id, usuario_id)
);

create index alunos_turma on public.alunos (turma_id);
create index alunos_usuario_ativo on public.alunos (usuario_id, ativo);

comment on table public.alunos is 'Alunos da EBD. turma_id nulo = sem turma. Desativar = soft delete (ativo = false).';

-- ------------------------------------------------------------------ regras extras (gatilhos)
-- Turma nova (ou trocando de faixa) só com faixa etária ATIVA.
create function public.validar_faixa_da_turma()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.faixa_etaria_id is distinct from old.faixa_etaria_id then
    if not exists (select 1 from public.faixas_etarias f where f.id = new.faixa_etaria_id and f.ativa) then
      raise exception 'Faixa etária inexistente ou inativa.' using errcode = 'P0001', hint = 'faixa_inativa';
    end if;
  end if;
  return new;
end;
$$;

create trigger turmas_validar_faixa
  before insert or update of faixa_etaria_id on public.turmas
  for each row execute function public.validar_faixa_da_turma();

-- Aluno só entra (ou muda) para turma ATIVA; continuar numa turma desativada é permitido.
create function public.validar_turma_do_aluno()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.turma_id is not null and (tg_op = 'INSERT' or new.turma_id is distinct from old.turma_id) then
    if not exists (select 1 from public.turmas t where t.id = new.turma_id and t.ativa) then
      raise exception 'Turma inexistente ou inativa.' using errcode = 'P0001', hint = 'turma_inativa';
    end if;
  end if;
  return new;
end;
$$;

create trigger alunos_validar_turma
  before insert or update of turma_id on public.alunos
  for each row execute function public.validar_turma_do_aluno();

create trigger faixas_etarias_updated_at before update on public.faixas_etarias
  for each row execute function public.definir_updated_at();
create trigger turmas_updated_at before update on public.turmas
  for each row execute function public.definir_updated_at();
create trigger alunos_updated_at before update on public.alunos
  for each row execute function public.definir_updated_at();

-- ------------------------------------------------------------------ faixas padrão
-- Toda conta começa com as 5 faixas de sempre (pode editar/desativar no Perfil).
create function public.criar_faixas_padrao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.faixas_etarias (usuario_id, nome, idade_minima, idade_maxima) values
    (new.id, 'Crianças', 3, 11),
    (new.id, 'Adolescentes', 12, 17),
    (new.id, 'Jovens', 18, 29),
    (new.id, 'Adultos', 30, 59),
    (new.id, 'Melhor idade', 60, null);
  return new;
end;
$$;

create trigger ao_criar_usuario_faixas
  after insert on public.usuarios
  for each row execute function public.criar_faixas_padrao();

-- Contas que já existiam.
insert into public.faixas_etarias (usuario_id, nome, idade_minima, idade_maxima)
select u.id, f.nome, f.idade_minima, f.idade_maxima
from public.usuarios u
cross join (values
  ('Crianças', 3::smallint, 11::smallint),
  ('Adolescentes', 12::smallint, 17::smallint),
  ('Jovens', 18::smallint, 29::smallint),
  ('Adultos', 30::smallint, 59::smallint),
  ('Melhor idade', 60::smallint, null::smallint)
) as f (nome, idade_minima, idade_maxima);

revoke execute on function public.validar_faixa_da_turma() from public, anon, authenticated;
revoke execute on function public.validar_turma_do_aluno() from public, anon, authenticated;
revoke execute on function public.criar_faixas_padrao() from public, anon, authenticated;

-- ------------------------------------------------------------------ segurança (RLS)
alter table public.faixas_etarias enable row level security;
alter table public.turmas enable row level security;
alter table public.alunos enable row level security;

create policy "dono le as faixas" on public.faixas_etarias for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria faixas" on public.faixas_etarias for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera faixas" on public.faixas_etarias for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);
-- Exclusão física só sem turmas (a FK de turmas bloqueia).
create policy "dono exclui faixas" on public.faixas_etarias for delete to authenticated
  using ((select auth.uid()) = usuario_id);

create policy "dono le as turmas" on public.turmas for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria turmas" on public.turmas for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera turmas" on public.turmas for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);

create policy "dono le os alunos" on public.alunos for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria alunos" on public.alunos for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera alunos" on public.alunos for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);

-- O app não troca o dono nem apaga turmas/alunos (soft delete).
revoke all on public.faixas_etarias, public.turmas, public.alunos from anon, authenticated;
grant select, delete on public.faixas_etarias to authenticated;
grant insert (nome, idade_minima, idade_maxima, ativa) on public.faixas_etarias to authenticated;
grant update (nome, idade_minima, idade_maxima, ativa) on public.faixas_etarias to authenticated;
grant select on public.turmas, public.alunos to authenticated;
grant insert (nome, faixa_etaria_id, ativa) on public.turmas to authenticated;
grant update (nome, faixa_etaria_id, ativa) on public.turmas to authenticated;
grant insert (nome, idade, telefone, data_nascimento, turma_id, ativo) on public.alunos to authenticated;
grant update (nome, idade, telefone, data_nascimento, turma_id, ativo) on public.alunos to authenticated;
