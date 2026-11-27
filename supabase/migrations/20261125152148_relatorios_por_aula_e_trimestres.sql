-- Migration aplicada no projeto Supabase (versão 20261125152148, nome relatorios_por_aula_e_trimestres).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Relatórios por aula e gestão de trimestres (cards "(Relatorio)" do Trello).
-- trimestres (quarters) → aulas (lessons) → relatorios_turma (lesson_class_reports) → presencas (chamada).
-- Cada conta é dona dos próprios dados (usuario_id = auth.uid(), RLS + FKs compostas).

-- Data de "hoje" do servidor no fuso da igreja (regras de trimestre futuro / aula futura).
create function public.hoje_ebd()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'America/Sao_Paulo')::date
$$;

-- ------------------------------------------------------------------ trimestres
create table public.trimestres (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  ano smallint not null
    constraint trimestres_ano_valido check (ano between 2000 and 2100),
  numero smallint not null
    constraint trimestres_numero_valido check (numero between 1 and 4),
  status text not null default 'aberto'
    constraint trimestres_status_valido check (status in ('aberto', 'fechado')),
  fechado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trimestres_fechado_em_coerente check ((status = 'fechado') = (fechado_em is not null)),
  constraint trimestres_unico unique (usuario_id, ano, numero),
  constraint trimestres_id_usuario unique (id, usuario_id)
);

comment on table public.trimestres is 'Trimestres do relatório (quarters). Aberto = recebe lançamentos; fechado = só consulta. Não existe trimestre futuro.';

-- POST /quarters: sem trimestre futuro (400). PATCH /quarters/:id/status: fechar só depois do fim do trimestre.
create function public.validar_trimestre()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_ebd();
  v_atual integer := extract(year from v_hoje)::integer * 4 + (extract(month from v_hoje)::integer - 1) / 3;
  v_fim date;
begin
  if tg_op = 'INSERT' then
    if new.ano * 4 + (new.numero - 1) > v_atual then
      raise exception 'Não é possível criar um trimestre futuro.'
        using errcode = 'P0001', hint = 'trimestre_futuro';
    end if;
    new.status := 'aberto';
    new.fechado_em := null;
    return new;
  end if;

  if new.status = 'fechado' and old.status = 'aberto' then
    v_fim := (make_date(new.ano, new.numero * 3, 1) + interval '1 month' - interval '1 day')::date;
    if v_hoje <= v_fim then
      raise exception 'O trimestre só pode ser fechado depois de %.', to_char(v_fim, 'DD/MM/YYYY')
        using errcode = 'P0001', hint = 'trimestre_em_andamento';
    end if;
    new.fechado_em := now();
  elsif new.status = 'aberto' and old.status = 'fechado' then
    new.fechado_em := null;
  end if;
  return new;
end;
$$;

create trigger trimestres_validar
  before insert or update of status on public.trimestres
  for each row execute function public.validar_trimestre();

-- ------------------------------------------------------------------ aulas
create table public.aulas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  trimestre_id uuid not null,
  -- Número da aula no trimestre (Aula 01, 02…), pela ordem das datas (gatilho numerar_aulas).
  numero smallint not null default 0
    constraint aulas_numero_valido check (numero >= 0),
  data date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aulas_trimestre_fk foreign key (trimestre_id, usuario_id)
    references public.trimestres (id, usuario_id),
  constraint aulas_data_unica unique (trimestre_id, data),
  constraint aulas_id_usuario unique (id, usuario_id)
);

create index aulas_usuario on public.aulas (usuario_id);

comment on table public.aulas is 'Aulas (lessons) de um trimestre. numero = ordem pela data. Só se exclui aula sem lançamentos e de trimestre aberto.';

-- ------------------------------------------------------------------ relatorios_turma
create table public.relatorios_turma (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  aula_id uuid not null,
  turma_id uuid not null,
  -- Snapshot dos alunos ativos da turma no primeiro lançamento (não muda com transferências futuras).
  matriculados integer not null
    constraint relatorios_turma_matriculados_valido check (matriculados >= 0),
  presentes integer not null default 0,
  visitantes integer not null default 0
    constraint relatorios_turma_visitantes_valido check (visitantes >= 0),
  biblias integer not null default 0
    constraint relatorios_turma_biblias_valido check (biblias >= 0),
  revistas integer not null default 0
    constraint relatorios_turma_revistas_valido check (revistas >= 0),
  oferta numeric(10, 2) not null default 0
    constraint relatorios_turma_oferta_valida check (oferta >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relatorios_turma_presentes_valido check (presentes between 0 and matriculados),
  constraint relatorios_turma_aula_fk foreign key (aula_id, usuario_id)
    references public.aulas (id, usuario_id),
  constraint relatorios_turma_turma_fk foreign key (turma_id, usuario_id)
    references public.turmas (id, usuario_id),
  constraint relatorios_turma_unico unique (aula_id, turma_id),
  constraint relatorios_turma_id_usuario unique (id, usuario_id)
);

create index relatorios_turma_turma on public.relatorios_turma (turma_id);
create index relatorios_turma_usuario on public.relatorios_turma (usuario_id);

comment on table public.relatorios_turma is 'Lançamento de uma turma numa aula (lesson_class_reports). Gravado só pela função salvar_relatorio_da_aula.';

-- ------------------------------------------------------------------ presencas (chamada)
create table public.presencas (
  relatorio_id uuid not null,
  aluno_id uuid not null,
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  presente boolean not null default false,
  primary key (relatorio_id, aluno_id),
  constraint presencas_relatorio_fk foreign key (relatorio_id, usuario_id)
    references public.relatorios_turma (id, usuario_id) on delete cascade,
  constraint presencas_aluno_fk foreign key (aluno_id, usuario_id)
    references public.alunos (id, usuario_id)
);

create index presencas_aluno on public.presencas (aluno_id);
create index presencas_usuario on public.presencas (usuario_id);

comment on table public.presencas is 'Chamada do lançamento: os alunos da turma naquele dia (snapshot) e quem estava presente.';

-- ------------------------------------------------------------------ gatilhos das aulas
-- POST /quarters/:id/lessons: trimestre da conta e aberto (403), data dentro do trimestre e não futura.
-- Excluir: só aula sem lançamentos de trimestre aberto.
create function public.validar_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trimestre public.trimestres;
begin
  if tg_op = 'DELETE' then
    -- Exclusão em cascata da conta (sem usuário na requisição) não é bloqueada.
    if (select auth.uid()) is null then
      return old;
    end if;
    select * into v_trimestre from public.trimestres t where t.id = old.trimestre_id;
    if v_trimestre.status = 'fechado' then
      raise exception 'Trimestre fechado: as aulas só podem ser consultadas.'
        using errcode = '42501', hint = 'trimestre_fechado';
    end if;
    if exists (select 1 from public.relatorios_turma r where r.aula_id = old.id) then
      raise exception 'A aula tem lançamentos: apague os lançamentos das turmas antes de excluir.'
        using errcode = 'P0001', hint = 'aula_com_lancamentos';
    end if;
    return old;
  end if;

  select * into v_trimestre from public.trimestres t
  where t.id = new.trimestre_id and t.usuario_id = new.usuario_id;
  if not found then
    raise exception 'Trimestre não encontrado.' using errcode = 'P0001', hint = 'trimestre_inexistente';
  end if;
  if v_trimestre.status = 'fechado' then
    raise exception 'Trimestre fechado: não recebe aulas novas.'
      using errcode = '42501', hint = 'trimestre_fechado';
  end if;
  if extract(year from new.data)::integer <> v_trimestre.ano
     or (extract(month from new.data)::integer - 1) / 3 + 1 <> v_trimestre.numero then
    raise exception 'A data da aula precisa estar dentro do trimestre.'
      using errcode = 'P0001', hint = 'aula_fora_do_trimestre';
  end if;
  if new.data > public.hoje_ebd() then
    raise exception 'Não é possível criar uma aula com data futura.'
      using errcode = 'P0001', hint = 'aula_futura';
  end if;
  return new;
end;
$$;

create trigger aulas_validar
  before insert or delete on public.aulas
  for each row execute function public.validar_aula();

-- Renumera as aulas do trimestre pela data (Aula 01 = a mais antiga).
create function public.numerar_aulas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trimestre uuid;
begin
  if tg_op = 'DELETE' then
    v_trimestre := old.trimestre_id;
  else
    v_trimestre := new.trimestre_id;
  end if;
  update public.aulas a
  set numero = o.ordem
  from (
    select x.id, row_number() over (order by x.data) as ordem
    from public.aulas x
    where x.trimestre_id = v_trimestre
  ) o
  where a.id = o.id and a.numero <> o.ordem;
  return null;
end;
$$;

create trigger aulas_numerar
  after insert or delete on public.aulas
  for each row execute function public.numerar_aulas();

-- Trava de trimestre fechado em qualquer gravação de lançamento (403).
create function public.travar_relatorio_fechado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_aula uuid;
begin
  -- Exclusão em cascata da conta (sem usuário na requisição) não é bloqueada.
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    v_aula := old.aula_id;
  else
    v_aula := new.aula_id;
  end if;
  if exists (
    select 1 from public.aulas a join public.trimestres t on t.id = a.trimestre_id
    where a.id = v_aula and t.status = 'fechado'
  ) then
    raise exception 'Trimestre fechado: os lançamentos só podem ser consultados.'
      using errcode = '42501', hint = 'trimestre_fechado';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger relatorios_turma_travar_fechado
  before insert or update or delete on public.relatorios_turma
  for each row execute function public.travar_relatorio_fechado();

create trigger trimestres_updated_at before update on public.trimestres
  for each row execute function public.definir_updated_at();
create trigger aulas_updated_at before update on public.aulas
  for each row execute function public.definir_updated_at();
create trigger relatorios_turma_updated_at before update on public.relatorios_turma
  for each row execute function public.definir_updated_at();

-- ------------------------------------------------------------------ GET /lessons/:id/reports
-- Cada turma da aula + o Relatório Final do Dia (totais). Turmas com lançamento aparecem sempre;
-- no trimestre aberto, as turmas ativas ainda sem lançamento vêm com os matriculados
-- pré-calculados (alunos ativos de hoje) e a chamada sem presenças.
create function public.relatorio_da_aula(p_aula_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aula public.aulas;
  v_trimestre public.trimestres;
  v_resultado jsonb;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  select * into v_aula from public.aulas a where a.id = p_aula_id and a.usuario_id = v_usuario;
  if not found then
    raise exception 'Aula não encontrada.' using errcode = 'P0001', hint = 'aula_inexistente';
  end if;
  select * into v_trimestre from public.trimestres t where t.id = v_aula.trimestre_id;

  with linhas as (
    select t.id as turma_id, t.nome, t.ativa, r.id as relatorio_id, true as lancado,
           r.matriculados, r.presentes, r.visitantes, r.biblias, r.revistas, r.oferta,
           coalesce((
             select jsonb_agg(jsonb_build_object('aluno_id', al.id, 'nome', al.nome, 'presente', p.presente)
                              order by al.nome)
             from public.presencas p join public.alunos al on al.id = p.aluno_id
             where p.relatorio_id = r.id
           ), '[]'::jsonb) as chamada
    from public.relatorios_turma r
    join public.turmas t on t.id = r.turma_id
    where r.aula_id = v_aula.id and r.usuario_id = v_usuario
    union all
    select t.id, t.nome, t.ativa, null, false,
           (select count(*) from public.alunos al where al.turma_id = t.id and al.ativo)::integer,
           0, 0, 0, 0, 0::numeric(10, 2),
           coalesce((
             select jsonb_agg(jsonb_build_object('aluno_id', al.id, 'nome', al.nome, 'presente', false)
                              order by al.nome)
             from public.alunos al
             where al.turma_id = t.id and al.ativo
           ), '[]'::jsonb)
    from public.turmas t
    where v_trimestre.status = 'aberto' and t.usuario_id = v_usuario and t.ativa
      and not exists (select 1 from public.relatorios_turma r where r.aula_id = v_aula.id and r.turma_id = t.id)
  )
  select jsonb_build_object(
    'aula', jsonb_build_object('id', v_aula.id, 'numero', v_aula.numero, 'data', v_aula.data,
                               'trimestre_id', v_aula.trimestre_id),
    'trimestre', jsonb_build_object('id', v_trimestre.id, 'ano', v_trimestre.ano, 'numero', v_trimestre.numero,
                                    'status', v_trimestre.status, 'fechado_em', v_trimestre.fechado_em),
    'turmas', coalesce(jsonb_agg(to_jsonb(l) order by l.nome), '[]'::jsonb),
    'totais', jsonb_build_object(
      'matriculados', coalesce(sum(l.matriculados) filter (where l.lancado), 0),
      'presentes', coalesce(sum(l.presentes) filter (where l.lancado), 0),
      'visitantes', coalesce(sum(l.visitantes) filter (where l.lancado), 0),
      'total', coalesce(sum(l.presentes + l.visitantes) filter (where l.lancado), 0),
      'biblias', coalesce(sum(l.biblias) filter (where l.lancado), 0),
      'revistas', coalesce(sum(l.revistas) filter (where l.lancado), 0),
      'oferta', coalesce(sum(l.oferta) filter (where l.lancado), 0)
    )
  )
  into v_resultado
  from linhas l;

  return v_resultado;
end;
$$;

-- ------------------------------------------------------------------ PUT /lessons/:id/reports
-- p_lancamentos: [{ turma_id, presentes: [aluno_id…], visitantes, biblias, revistas, oferta }]
-- ou [{ turma_id, remover: true }]. Tudo numa transação; devolve relatorio_da_aula.
create function public.salvar_relatorio_da_aula(p_aula_id uuid, p_lancamentos jsonb)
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
  select t.status into v_status from public.trimestres t where t.id = v_aula.trimestre_id for share;
  if v_status = 'fechado' then
    raise exception 'Trimestre fechado: os lançamentos só podem ser consultados.'
      using errcode = '42501', hint = 'trimestre_fechado';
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
      -- Snapshot: matriculados e chamada = alunos ativos da turma agora.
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

-- ------------------------------------------------------------------ segurança
alter table public.trimestres enable row level security;
alter table public.aulas enable row level security;
alter table public.relatorios_turma enable row level security;
alter table public.presencas enable row level security;

create policy "dono le os trimestres" on public.trimestres for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria trimestres" on public.trimestres for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera trimestres" on public.trimestres for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);

create policy "dono le as aulas" on public.aulas for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria aulas" on public.aulas for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono exclui aulas" on public.aulas for delete to authenticated
  using ((select auth.uid()) = usuario_id);

create policy "dono le os lancamentos" on public.relatorios_turma for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono le as presencas" on public.presencas for select to authenticated
  using ((select auth.uid()) = usuario_id);

-- Lançamentos só pela função (o app não grava direto); trimestre só troca o status.
revoke all on public.trimestres, public.aulas, public.relatorios_turma, public.presencas from anon, authenticated;
grant select on public.trimestres, public.aulas, public.relatorios_turma, public.presencas to authenticated;
grant insert (ano, numero) on public.trimestres to authenticated;
grant update (status) on public.trimestres to authenticated;
grant insert (trimestre_id, data) on public.aulas to authenticated;
grant delete on public.aulas to authenticated;

revoke execute on function public.validar_trimestre() from public, anon, authenticated;
revoke execute on function public.validar_aula() from public, anon, authenticated;
revoke execute on function public.numerar_aulas() from public, anon, authenticated;
revoke execute on function public.travar_relatorio_fechado() from public, anon, authenticated;
revoke execute on function public.hoje_ebd() from public, anon;
grant execute on function public.hoje_ebd() to authenticated;
revoke execute on function public.relatorio_da_aula(uuid) from public, anon;
grant execute on function public.relatorio_da_aula(uuid) to authenticated;
revoke execute on function public.salvar_relatorio_da_aula(uuid, jsonb) from public, anon;
grant execute on function public.salvar_relatorio_da_aula(uuid, jsonb) to authenticated;
