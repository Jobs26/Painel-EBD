-- Migration aplicada no projeto Supabase (versão 20261125175457, nome balanco_e_despesas).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Balanço e gastos (cards "(Balanço e gasto)" do Trello).
-- tipos_despesa (expense_types) → despesas (expenses), ligadas ao trimestre (quarters) pela data.
-- Balanço (GET /financial/balance) e presença da Home por funções. Cada conta é dona dos próprios
-- dados (usuario_id = auth.uid(), RLS + FKs compostas).

-- ------------------------------------------------------------------ tipos_despesa
create table public.tipos_despesa (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nome text not null
    constraint tipos_despesa_nome_tamanho check (char_length(btrim(nome)) between 2 and 40),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tipos_despesa_id_usuario unique (id, usuario_id)
);

-- Nome único por conta (sem diferenciar maiúsculas nem espaços nas pontas).
create unique index tipos_despesa_nome_unico on public.tipos_despesa (usuario_id, lower(btrim(nome)));

comment on table public.tipos_despesa is 'Tipos de despesa (expense_types), gerenciados no Perfil → Cadastros especiais. Inativo = some do formulário de gastos; com despesas não pode ser excluído (só inativado).';

-- ------------------------------------------------------------------ despesas
create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nome text not null
    constraint despesas_nome_tamanho check (char_length(btrim(nome)) between 1 and 60),
  tipo_despesa_id uuid not null,
  descricao text
    constraint despesas_descricao_tamanho check (char_length(descricao) <= 200),
  valor numeric(10, 2) not null
    constraint despesas_valor_positivo check (valor > 0),
  -- Data do lançamento: define o trimestre de onde o valor é abatido.
  data date not null,
  -- Preenchido pelo gatilho validar_despesa a partir da data (o app não escolhe).
  trimestre_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Sem ON DELETE: tipo com despesas não pode ser excluído (só inativado).
  constraint despesas_tipo_fk foreign key (tipo_despesa_id, usuario_id)
    references public.tipos_despesa (id, usuario_id),
  constraint despesas_trimestre_fk foreign key (trimestre_id, usuario_id)
    references public.trimestres (id, usuario_id),
  constraint despesas_id_usuario unique (id, usuario_id)
);

-- Balanço por trimestre e filtros por faixa de datas.
create index despesas_trimestre on public.despesas (trimestre_id);
create index despesas_usuario_data on public.despesas (usuario_id, data);
create index despesas_tipo on public.despesas (tipo_despesa_id);
create index aulas_usuario_data on public.aulas (usuario_id, data);

comment on table public.despesas is 'Gastos da escola (expenses). Saldo = ofertas − despesas do mesmo trimestre. Trimestre fechado não recebe, altera nem exclui despesas.';

-- ------------------------------------------------------------------ regras (gatilho)
-- POST/PUT/DELETE /expenses: data não futura; trimestre da data (cadastrado na hora se faltar)
-- aberto, senão 403; tipo existente e ATIVO ao lançar ou trocar de tipo.
create function public.validar_despesa()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ano smallint;
  v_numero smallint;
  v_trimestre public.trimestres;
begin
  -- Exclusão em cascata da conta (sem usuário na requisição) não é bloqueada.
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Despesa que já está num trimestre fechado não muda nem sai.
  if tg_op in ('UPDATE', 'DELETE') then
    if exists (select 1 from public.trimestres t where t.id = old.trimestre_id and t.status = 'fechado') then
      raise exception 'Trimestre fechado: os gastos dele só podem ser consultados.'
        using errcode = '42501', hint = 'trimestre_fechado';
    end if;
    if tg_op = 'DELETE' then return old; end if;
  end if;

  if new.data > public.hoje_ebd() then
    raise exception 'A data do gasto não pode ser futura.' using errcode = 'P0001', hint = 'despesa_futura';
  end if;

  v_ano := extract(year from new.data)::smallint;
  v_numero := ((extract(month from new.data)::integer - 1) / 3 + 1)::smallint;
  select * into v_trimestre from public.trimestres t
  where t.usuario_id = new.usuario_id and t.ano = v_ano and t.numero = v_numero;
  if not found then
    -- Lançamento retroativo num trimestre ainda não cadastrado: cadastra (aberto).
    -- (usuario_id vem do default auth.uid(), igual a new.usuario_id pela RLS.)
    insert into public.trimestres (ano, numero) values (v_ano, v_numero)
    on conflict on constraint trimestres_unico do nothing;
    select * into v_trimestre from public.trimestres t
    where t.usuario_id = new.usuario_id and t.ano = v_ano and t.numero = v_numero;
  end if;
  if v_trimestre.status = 'fechado' then
    raise exception 'O %º trimestre de % está fechado: escolha uma data de um trimestre aberto.', v_numero, v_ano
      using errcode = '42501', hint = 'trimestre_fechado';
  end if;
  new.trimestre_id := v_trimestre.id;

  if tg_op = 'INSERT' or new.tipo_despesa_id is distinct from old.tipo_despesa_id then
    if not exists (
      select 1 from public.tipos_despesa d
      where d.id = new.tipo_despesa_id and d.usuario_id = new.usuario_id and d.ativo
    ) then
      raise exception 'Tipo de despesa inexistente ou inativo.' using errcode = 'P0001', hint = 'tipo_inativo';
    end if;
  end if;

  new.nome := btrim(new.nome);
  new.descricao := nullif(btrim(new.descricao), '');
  return new;
end;
$$;

create trigger despesas_validar
  before insert or update or delete on public.despesas
  for each row execute function public.validar_despesa();

create trigger tipos_despesa_updated_at before update on public.tipos_despesa
  for each row execute function public.definir_updated_at();
create trigger despesas_updated_at before update on public.despesas
  for each row execute function public.definir_updated_at();

-- ------------------------------------------------------------------ tipos padrão
-- Toda conta começa com os tipos que o app tinha fixos (pode editar/inativar no Perfil).
create function public.criar_tipos_despesa_padrao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tipos_despesa (usuario_id, nome) values
    (new.id, 'Revistas'),
    (new.id, 'Insumos'),
    (new.id, 'Outros');
  return new;
end;
$$;

create trigger ao_criar_usuario_tipos_despesa
  after insert on public.usuarios
  for each row execute function public.criar_tipos_despesa_padrao();

-- Contas que já existiam.
insert into public.tipos_despesa (usuario_id, nome)
select u.id, d.nome
from public.usuarios u
cross join (values ('Revistas'), ('Insumos'), ('Outros')) as d (nome);

revoke execute on function public.validar_despesa() from public, anon, authenticated;
revoke execute on function public.criar_tipos_despesa_padrao() from public, anon, authenticated;

-- ------------------------------------------------------------------ GET /financial/balance
-- Balanço = ofertas lançadas − despesas.
-- - Com p_trimestre_id (tela de Relatórios): SÓ aquele trimestre (sem somar outros).
-- - Sem trimestre: a faixa de datas p_inicio..p_fim (padrão = trimestre atual, Home).
create function public.balanco(p_trimestre_id uuid default null, p_inicio date default null, p_fim date default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_hoje date := public.hoje_ebd();
  v_trimestre public.trimestres;
  v_inicio date;
  v_fim date;
  v_ofertas numeric(12, 2);
  v_despesas numeric(12, 2);
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;

  if p_trimestre_id is not null then
    select * into v_trimestre from public.trimestres t where t.id = p_trimestre_id and t.usuario_id = v_usuario;
    if not found then
      raise exception 'Trimestre não encontrado.' using errcode = 'P0001', hint = 'trimestre_inexistente';
    end if;
    v_inicio := make_date(v_trimestre.ano, (v_trimestre.numero - 1) * 3 + 1, 1);
    v_fim := (v_inicio + interval '3 months' - interval '1 day')::date;
    select coalesce(sum(r.oferta), 0) into v_ofertas
    from public.relatorios_turma r join public.aulas a on a.id = r.aula_id
    where a.trimestre_id = v_trimestre.id;
    select coalesce(sum(d.valor), 0) into v_despesas
    from public.despesas d where d.trimestre_id = v_trimestre.id;
  else
    v_inicio := coalesce(p_inicio, date_trunc('quarter', v_hoje)::date);
    v_fim := coalesce(p_fim, (date_trunc('quarter', v_hoje) + interval '3 months' - interval '1 day')::date);
    if v_inicio > v_fim then
      raise exception 'A data inicial precisa ser anterior ou igual à data final.'
        using errcode = 'P0001', hint = 'periodo_invalido';
    end if;
    select coalesce(sum(r.oferta), 0) into v_ofertas
    from public.relatorios_turma r join public.aulas a on a.id = r.aula_id
    where a.usuario_id = v_usuario and a.data between v_inicio and v_fim;
    select coalesce(sum(d.valor), 0) into v_despesas
    from public.despesas d where d.usuario_id = v_usuario and d.data between v_inicio and v_fim;
  end if;

  return jsonb_build_object(
    'trimestre_id', v_trimestre.id,
    'inicio', v_inicio,
    'fim', v_fim,
    'ofertas', v_ofertas,
    'despesas', v_despesas,
    'saldo', v_ofertas - v_despesas
  );
end;
$$;

-- ------------------------------------------------------------------ presença (Home)
-- Presença = presentes ÷ matriculados das aulas lançadas na faixa de datas (padrão = trimestre atual),
-- por turma e no geral.
create function public.presenca(p_inicio date default null, p_fim date default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_hoje date := public.hoje_ebd();
  v_inicio date := coalesce(p_inicio, date_trunc('quarter', v_hoje)::date);
  v_fim date := coalesce(p_fim, (date_trunc('quarter', v_hoje) + interval '3 months' - interval '1 day')::date);
  v_turmas jsonb;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  if v_inicio > v_fim then
    raise exception 'A data inicial precisa ser anterior ou igual à data final.'
      using errcode = 'P0001', hint = 'periodo_invalido';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'turma_id', x.turma_id,
           'presentes', x.presentes,
           'matriculados', x.matriculados,
           'aulas', x.aulas
         ) order by x.turma_id), '[]'::jsonb)
  into v_turmas
  from (
    select r.turma_id, sum(r.presentes)::integer as presentes, sum(r.matriculados)::integer as matriculados,
           count(*)::integer as aulas
    from public.relatorios_turma r join public.aulas a on a.id = r.aula_id
    where a.usuario_id = v_usuario and a.data between v_inicio and v_fim
    group by r.turma_id
  ) x;

  return jsonb_build_object('inicio', v_inicio, 'fim', v_fim, 'turmas', v_turmas);
end;
$$;

revoke execute on function public.balanco(uuid, date, date) from public, anon;
revoke execute on function public.presenca(date, date) from public, anon;
grant execute on function public.balanco(uuid, date, date) to authenticated;
grant execute on function public.presenca(date, date) to authenticated;

-- ------------------------------------------------------------------ segurança (RLS)
alter table public.tipos_despesa enable row level security;
alter table public.despesas enable row level security;

create policy "dono le os tipos de despesa" on public.tipos_despesa for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria tipos de despesa" on public.tipos_despesa for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera tipos de despesa" on public.tipos_despesa for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);
-- Exclusão física só sem despesas (a FK de despesas bloqueia).
create policy "dono exclui tipos de despesa" on public.tipos_despesa for delete to authenticated
  using ((select auth.uid()) = usuario_id);

create policy "dono le as despesas" on public.despesas for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "dono cria despesas" on public.despesas for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
create policy "dono altera despesas" on public.despesas for update to authenticated
  using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);
create policy "dono exclui despesas" on public.despesas for delete to authenticated
  using ((select auth.uid()) = usuario_id);

-- O app não troca o dono nem escolhe o trimestre (vem da data).
revoke all on public.tipos_despesa, public.despesas from anon, authenticated;
grant select, delete on public.tipos_despesa to authenticated;
grant insert (nome, ativo) on public.tipos_despesa to authenticated;
grant update (nome, ativo) on public.tipos_despesa to authenticated;
grant select, delete on public.despesas to authenticated;
grant insert (nome, tipo_despesa_id, descricao, valor, data) on public.despesas to authenticated;
grant update (nome, tipo_despesa_id, descricao, valor, data) on public.despesas to authenticated;
