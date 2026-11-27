-- AULAS PLANEJADAS NO PERÍODO (pedido da usuária, 2026-11-26)
--
-- Novo fluxo do relatório: ao cadastrar o período de aulas a usuária informa a QUANTIDADE de
-- aulas (obrigatória) e o banco cria as aulas numeradas (Aula 01..N) SEM data. A data de cada
-- aula é informada na tela de lançamento (obrigatória para salvar) — por `lancar_aula` /
-- `lancar_sem_aula`, que gravam a data e o lançamento numa transação só.
--
-- Regras:
-- - O número da aula é FIXO (dado na criação: maior número + 1). Antes vinha da ordem das datas.
--   Ao excluir uma aula, as seguintes sobem uma posição.
-- - A data, quando informada: dentro do período, não futura, sem repetir e NA ORDEM dos números
--   (a Aula 03 fica depois da 02 e antes da 04) — hint `aula_fora_de_ordem`.
-- - Lançamento e "não houve aula" precisam da data (hints `aula_sem_data` / check).
-- - O período comporta no máximo 1 aula por dia (e 100 no total) — hint `aulas_demais`; encurtar
--   as datas não pode deixar menos dias do que aulas (hint `periodo_curto`).
-- A coluna `aulas.data` passa a aceitar NULL na migration seguinte
-- (`..._aulas_data_opcional`, só o `drop not null`).

-- Dia sem aula também precisa da data (qual domingo não teve aula).
alter table public.aulas
  add constraint aulas_sem_aula_com_data check (not sem_aula or data is not null);

-- ---------------------------------------------------------------------------
-- Validação da data de uma aula (dentro do período, não futura, na ordem dos números)
-- ---------------------------------------------------------------------------
create or replace function public.validar_data_da_aula(p_aula public.aulas, p_periodo public.periodos_aula)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_numero smallint;
  v_data date;
begin
  if p_aula.data not between p_periodo.data_inicio and p_periodo.data_fim then
    raise exception 'A data da aula precisa estar dentro do período (% a %).',
      to_char(p_periodo.data_inicio, 'DD/MM/YYYY'), to_char(p_periodo.data_fim, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'aula_fora_do_periodo';
  end if;
  if p_aula.data > public.hoje_ebd() then
    raise exception 'A data da aula não pode ser futura.' using errcode = 'P0001', hint = 'aula_futura';
  end if;

  -- As datas seguem a ordem dos números: a aula anterior (com data) tem data menor…
  select x.numero, x.data into v_numero, v_data
  from public.aulas x
  where x.periodo_id = p_aula.periodo_id and x.id <> p_aula.id and x.numero < p_aula.numero and x.data is not null
  order by x.numero desc
  limit 1;
  if v_data is not null and v_data >= p_aula.data then
    raise exception 'A Aula % precisa ser depois da Aula % (%).',
      lpad(p_aula.numero::text, 2, '0'), lpad(v_numero::text, 2, '0'), to_char(v_data, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'aula_fora_de_ordem';
  end if;

  -- …e a seguinte (com data), maior.
  v_numero := null;
  v_data := null;
  select x.numero, x.data into v_numero, v_data
  from public.aulas x
  where x.periodo_id = p_aula.periodo_id and x.id <> p_aula.id and x.numero > p_aula.numero and x.data is not null
  order by x.numero
  limit 1;
  if v_data is not null and v_data <= p_aula.data then
    raise exception 'A Aula % precisa ser antes da Aula % (%).',
      lpad(p_aula.numero::text, 2, '0'), lpad(v_numero::text, 2, '0'), to_char(v_data, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'aula_fora_de_ordem';
  end if;
end;
$$;

revoke execute on function public.validar_data_da_aula(public.aulas, public.periodos_aula) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho das aulas: número fixo na criação, data validada ao criar e ao mudar
-- ---------------------------------------------------------------------------
create or replace function public.validar_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_periodo public.periodos_aula;
  v_total integer;
  v_ultimo integer;
  v_limite integer;
begin
  if tg_op = 'DELETE' then
    if (select auth.uid()) is null then
      return old;
    end if;
    select * into v_periodo from public.periodos_aula p where p.id = old.periodo_id;
    if v_periodo.status = 'fechado' then
      raise exception 'Período fechado: as aulas só podem ser consultadas.'
        using errcode = '42501', hint = 'periodo_fechado';
    end if;
    if exists (select 1 from public.relatorios_turma r where r.aula_id = old.id) then
      raise exception 'A aula tem lançamentos: apague os lançamentos das turmas antes de excluir.'
        using errcode = 'P0001', hint = 'aula_com_lancamentos';
    end if;
    return old;
  end if;

  select * into v_periodo from public.periodos_aula p
  where p.id = new.periodo_id and p.usuario_id = new.usuario_id;
  if not found then
    raise exception 'Período de aulas não encontrado.' using errcode = 'P0001', hint = 'periodo_inexistente';
  end if;

  if tg_op = 'INSERT' then
    if v_periodo.status = 'fechado' then
      raise exception 'Período fechado: não recebe aulas novas.'
        using errcode = '42501', hint = 'periodo_fechado';
    end if;
    -- Uma criação de cada vez por período (o número é o maior + 1).
    perform pg_advisory_xact_lock(hashtextextended('aulas:' || new.periodo_id::text, 0));
    select count(*), coalesce(max(a.numero), 0) into v_total, v_ultimo
    from public.aulas a where a.periodo_id = new.periodo_id;
    v_limite := least(v_periodo.data_fim - v_periodo.data_inicio + 1, 100);
    if v_total >= v_limite then
      raise exception 'O período comporta no máximo % aulas (uma por dia, até 100).', v_limite
        using errcode = 'P0001', hint = 'aulas_demais';
    end if;
    new.numero := v_ultimo + 1;
    if new.data is not null then
      perform public.validar_data_da_aula(new, v_periodo);
    end if;
    return new;
  end if;

  -- UPDATE: só a data é validada (número e "sem aula" mudam pelas funções do banco).
  if new.data is distinct from old.data then
    if v_periodo.status = 'fechado' then
      raise exception 'Período fechado: os lançamentos só podem ser consultados.'
        using errcode = '42501', hint = 'periodo_fechado';
    end if;
    if new.data is null then
      if new.sem_aula or exists (select 1 from public.relatorios_turma r where r.aula_id = new.id) then
        raise exception 'Informe a data da aula.' using errcode = 'P0001', hint = 'data_obrigatoria';
      end if;
    else
      perform public.validar_data_da_aula(new, v_periodo);
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger aulas_validar
  before insert or update or delete on public.aulas
  for each row execute function public.validar_aula();

-- Número fixo: só a exclusão renumera (as aulas seguintes sobem uma posição).
create or replace function public.numerar_aulas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'DELETE' then
    return null;
  end if;
  update public.aulas a
  set numero = o.ordem
  from (
    select x.id, row_number() over (order by x.numero, x.id) as ordem
    from public.aulas x
    where x.periodo_id = old.periodo_id
  ) o
  where a.id = o.id and a.numero <> o.ordem;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Período: encurtar as datas não pode deixar menos dias do que aulas
-- ---------------------------------------------------------------------------
create or replace function public.validar_periodo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_ebd();
  v_aulas integer;
begin
  if tg_op = 'DELETE' then
    -- Exclusão em cascata da conta (sem usuário na requisição) não é bloqueada.
    if (select auth.uid()) is null then
      return old;
    end if;
    if old.status = 'fechado' then
      raise exception 'Período fechado: reabra antes de excluir.'
        using errcode = '42501', hint = 'periodo_fechado';
    end if;
    -- Com aulas ou gastos a FK recusa (23503).
    return old;
  end if;

  new.nome := btrim(new.nome);

  if tg_op = 'INSERT' then
    new.status := 'aberto';
    new.fechado_em := null;
    new.ano := null;
    new.numero := null;
    return new;
  end if;

  if old.status = 'fechado' and new.status = 'fechado'
     and (new.nome is distinct from old.nome or new.data_inicio <> old.data_inicio or new.data_fim <> old.data_fim) then
    raise exception 'Período fechado: reabra para alterar o nome ou as datas.'
      using errcode = '42501', hint = 'periodo_fechado';
  end if;

  if new.data_inicio <> old.data_inicio or new.data_fim <> old.data_fim then
    if exists (select 1 from public.aulas a
               where a.periodo_id = new.id and a.data not between new.data_inicio and new.data_fim)
       or exists (select 1 from public.despesas d
                  where d.periodo_id = new.id and d.data not between new.data_inicio and new.data_fim) then
      raise exception 'Há aulas ou gastos deste período fora das novas datas.'
        using errcode = 'P0001', hint = 'periodo_com_dados_fora';
    end if;
    select count(*) into v_aulas from public.aulas a where a.periodo_id = new.id;
    if v_aulas > new.data_fim - new.data_inicio + 1 then
      raise exception 'O período tem % aulas: precisa ter pelo menos % dias.', v_aulas, v_aulas
        using errcode = 'P0001', hint = 'periodo_curto';
    end if;
    -- Deixou de ser o trimestre migrado.
    new.ano := null;
    new.numero := null;
  end if;

  if new.status = 'fechado' and old.status = 'aberto' then
    if v_hoje <= new.data_fim then
      raise exception 'O período só pode ser fechado depois de %.', to_char(new.data_fim, 'DD/MM/YYYY')
        using errcode = 'P0001', hint = 'periodo_em_andamento';
    end if;
    new.fechado_em := now();
  elsif new.status = 'aberto' and old.status = 'fechado' then
    new.fechado_em := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lançamento precisa da data da aula
-- ---------------------------------------------------------------------------
create or replace function public.travar_lancamento_sem_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.aulas a where a.id = new.aula_id and a.sem_aula) then
    raise exception 'Neste dia não houve aula: desfaça o "Não houve aula" para lançar.'
      using errcode = 'P0001', hint = 'aula_sem_aula';
  end if;
  if exists (select 1 from public.aulas a where a.id = new.aula_id and a.data is null) then
    raise exception 'Informe a data da aula antes de lançar.'
      using errcode = 'P0001', hint = 'aula_sem_data';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- POST /lesson-periods (com a quantidade de aulas)
-- ---------------------------------------------------------------------------
create or replace function public.criar_periodo_com_aulas(
  p_nome text,
  p_data_inicio date,
  p_data_fim date,
  p_quantidade integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_periodo public.periodos_aula;
  v_limite integer;
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade < 1 then
    raise exception 'Informe a quantidade de aulas do período (pelo menos 1).'
      using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;

  insert into public.periodos_aula (nome, data_inicio, data_fim)
  values (p_nome, p_data_inicio, p_data_fim)
  returning * into v_periodo;

  v_limite := least(v_periodo.data_fim - v_periodo.data_inicio + 1, 100);
  if p_quantidade > v_limite then
    raise exception 'Este período comporta no máximo % aulas (uma por dia, até 100).', v_limite
      using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;

  -- As aulas nascem numeradas e sem data (a data vem no lançamento).
  insert into public.aulas (periodo_id)
  select v_periodo.id from generate_series(1, p_quantidade);

  return jsonb_build_object(
    'periodo', to_jsonb(v_periodo),
    'aulas', coalesce((select jsonb_agg(to_jsonb(a) order by a.numero)
                       from public.aulas a where a.periodo_id = v_periodo.id), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.criar_periodo_com_aulas(text, date, date, integer) from public, anon;
grant execute on function public.criar_periodo_com_aulas(text, date, date, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Data da aula + lançamento (PUT /lessons/:id/reports) e data + "não houve aula"
-- ---------------------------------------------------------------------------
create or replace function public.definir_data_da_aula(p_aula_id uuid, p_data date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  if p_data is null then
    raise exception 'Informe a data da aula.' using errcode = 'P0001', hint = 'data_obrigatoria';
  end if;
  perform 1 from public.aulas a where a.id = p_aula_id and a.usuario_id = v_usuario for update;
  if not found then
    raise exception 'Aula não encontrada.' using errcode = 'P0001', hint = 'aula_inexistente';
  end if;
  -- O gatilho `aulas_validar` confere período aberto, limites, futuro e ordem.
  update public.aulas a set data = p_data where a.id = p_aula_id and a.data is distinct from p_data;
end;
$$;

revoke execute on function public.definir_data_da_aula(uuid, date) from public, anon, authenticated;

create or replace function public.lancar_aula(p_aula_id uuid, p_data date, p_lancamentos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.definir_data_da_aula(p_aula_id, p_data);
  return public.salvar_relatorio_da_aula(p_aula_id, p_lancamentos);
end;
$$;

revoke execute on function public.lancar_aula(uuid, date, jsonb) from public, anon;
grant execute on function public.lancar_aula(uuid, date, jsonb) to authenticated;

create or replace function public.lancar_sem_aula(p_aula_id uuid, p_data date, p_observacao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.definir_data_da_aula(p_aula_id, p_data);
  return public.definir_sem_aula(p_aula_id, true, p_observacao);
end;
$$;

revoke execute on function public.lancar_sem_aula(uuid, date, text) from public, anon;
grant execute on function public.lancar_sem_aula(uuid, date, text) to authenticated;
