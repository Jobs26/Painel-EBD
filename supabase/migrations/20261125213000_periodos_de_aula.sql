-- Aplicada pela usuária no SQL Editor do Supabase em 2026-11-25 (fora do histórico do MCP: o apply_migration voltava recusado).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Períodos de aulas no lugar dos trimestres fixos (parte 1: estrutura e regras).
-- A tabela trimestres vira periodos_aula: cada conta define o NOME e as DATAS (início e fim) de
-- cada período; os períodos não se sobrepõem. Aberto = recebe aulas, lançamentos e gastos;
-- fechado = só consulta (fechar só depois da data final; reabrir pode). Período futuro pode ser
-- cadastrado (as aulas e os gastos continuam sem data futura).
-- Dados existentes: cada trimestre vira um período com as mesmas datas ("4º trimestre de 2026").
-- Nenhuma linha é apagada e nenhuma coluna/regra é removida (pedido da usuária): ano e numero
-- ficam como LEGADO (preenchidos só nos períodos migrados) e a função balanco mantém o nome do
-- parâmetro p_trimestre_id (= id do período). Únicos comandos com DROP: os 2 "drop not null".

begin;

create extension if not exists btree_gist with schema extensions;

-- ------------------------------------------------------------------ tabela
alter table public.trimestres rename to periodos_aula;

alter trigger trimestres_updated_at on public.periodos_aula rename to periodos_aula_updated_at;
alter trigger trimestres_validar on public.periodos_aula rename to periodos_aula_validar_status;
alter function public.validar_trimestre() rename to validar_periodo;
alter table public.periodos_aula rename constraint trimestres_pkey to periodos_aula_pkey;
alter table public.periodos_aula rename constraint trimestres_id_usuario to periodos_aula_id_usuario;
alter table public.periodos_aula rename constraint trimestres_status_valido to periodos_aula_status_valido;
alter table public.periodos_aula rename constraint trimestres_fechado_em_coerente to periodos_aula_fechado_em_coerente;
alter table public.periodos_aula rename constraint trimestres_usuario_id_fkey to periodos_aula_usuario_id_fkey;
alter table public.periodos_aula rename constraint trimestres_unico to periodos_aula_legado_trimestre_unico;
alter table public.periodos_aula rename constraint trimestres_ano_valido to periodos_aula_legado_ano_valido;
alter table public.periodos_aula rename constraint trimestres_numero_valido to periodos_aula_legado_numero_valido;

alter table public.aulas rename column trimestre_id to periodo_id;
alter table public.aulas rename constraint aulas_trimestre_fk to aulas_periodo_fk;
alter table public.despesas rename column trimestre_id to periodo_id;
alter table public.despesas rename constraint despesas_trimestre_fk to despesas_periodo_fk;
alter index public.despesas_trimestre rename to despesas_periodo;

alter table public.periodos_aula
  add column nome text,
  add column data_inicio date,
  add column data_fim date;

-- Trimestres que já existiam: mesmas datas, nome "4º trimestre de 2026".
update public.periodos_aula
set nome = numero::text || 'º trimestre de ' || ano::text,
    data_inicio = make_date(ano, (numero - 1) * 3 + 1, 1),
    data_fim = (make_date(ano, (numero - 1) * 3 + 1, 1) + interval '3 months' - interval '1 day')::date;

-- Períodos novos não têm ano/número de trimestre (os únicos 2 comandos com DROP: só liberam o NOT NULL).
alter table public.periodos_aula
  alter column ano drop not null,
  alter column numero drop not null,
  alter column nome set not null,
  alter column data_inicio set not null,
  alter column data_fim set not null,
  add constraint periodos_aula_nome_tamanho check (char_length(btrim(nome)) between 2 and 40),
  add constraint periodos_aula_datas_validas check (data_inicio <= data_fim),
  add constraint periodos_aula_datas_no_limite check (data_inicio >= date '2000-01-01' and data_fim <= date '2100-12-31'),
  -- Dois períodos da mesma conta não podem ter dias em comum (a data define o período).
  add constraint periodos_aula_sem_sobreposicao
    exclude using gist (usuario_id with =, daterange(data_inicio, data_fim, '[]') with &&);

create index periodos_aula_usuario_inicio on public.periodos_aula (usuario_id, data_inicio);

comment on table public.periodos_aula is 'Períodos de aulas (antes trimestres fixos): nome e datas definidos pela conta, sem sobreposição. Aberto = recebe aulas, lançamentos e gastos; fechado = só consulta (fecha só depois da data final).';
comment on column public.periodos_aula.ano is 'LEGADO do trimestre fixo: só nos períodos migrados de trimestres; o app não usa.';
comment on column public.periodos_aula.numero is 'LEGADO do trimestre fixo: só nos períodos migrados de trimestres; o app não usa.';
comment on column public.aulas.periodo_id is 'Período de aulas da data da aula.';
comment on column public.despesas.periodo_id is 'Período de aulas da data do gasto (preenchido pelo gatilho validar_despesa).';

-- ------------------------------------------------------------------ regras do período
-- POST /lesson-periods, PUT /lesson-periods/:id, PATCH /lesson-periods/:id/status, DELETE.
-- Dois gatilhos usam esta função: periodos_aula_validar_status (insert ou status) e
-- periodos_aula_validar (nome/datas ou delete).
create or replace function public.validar_periodo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_ebd();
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

create trigger periodos_aula_validar
  before update of nome, data_inicio, data_fim or delete on public.periodos_aula
  for each row execute function public.validar_periodo();

-- ------------------------------------------------------------------ aulas
-- POST /lesson-periods/:id/lessons: período da conta e aberto (403), data dentro do período e não futura.
-- Excluir: só aula sem lançamentos de período aberto.
create or replace function public.validar_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_periodo public.periodos_aula;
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
  if v_periodo.status = 'fechado' then
    raise exception 'Período fechado: não recebe aulas novas.'
      using errcode = '42501', hint = 'periodo_fechado';
  end if;
  if new.data not between v_periodo.data_inicio and v_periodo.data_fim then
    raise exception 'A data da aula precisa estar dentro do período (% a %).',
      to_char(v_periodo.data_inicio, 'DD/MM/YYYY'), to_char(v_periodo.data_fim, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'aula_fora_do_periodo';
  end if;
  if new.data > public.hoje_ebd() then
    raise exception 'Não é possível criar uma aula com data futura.'
      using errcode = 'P0001', hint = 'aula_futura';
  end if;
  return new;
end;
$$;

-- Renumera as aulas do período pela data (Aula 01 = a mais antiga).
create or replace function public.numerar_aulas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_periodo uuid;
begin
  if tg_op = 'DELETE' then
    v_periodo := old.periodo_id;
  else
    v_periodo := new.periodo_id;
  end if;
  update public.aulas a
  set numero = o.ordem
  from (
    select x.id, row_number() over (order by x.data) as ordem
    from public.aulas x
    where x.periodo_id = v_periodo
  ) o
  where a.id = o.id and a.numero <> o.ordem;
  return null;
end;
$$;

-- Trava de período fechado em qualquer gravação de lançamento (403).
create or replace function public.travar_relatorio_fechado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_aula uuid;
begin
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
    select 1 from public.aulas a join public.periodos_aula p on p.id = a.periodo_id
    where a.id = v_aula and p.status = 'fechado'
  ) then
    raise exception 'Período fechado: os lançamentos só podem ser consultados.'
      using errcode = '42501', hint = 'periodo_fechado';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- ------------------------------------------------------------------ GET /lessons/:id/reports
create or replace function public.relatorio_da_aula(p_aula_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aula public.aulas;
  v_periodo public.periodos_aula;
  v_resultado jsonb;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  select * into v_aula from public.aulas a where a.id = p_aula_id and a.usuario_id = v_usuario;
  if not found then
    raise exception 'Aula não encontrada.' using errcode = 'P0001', hint = 'aula_inexistente';
  end if;
  select * into v_periodo from public.periodos_aula p where p.id = v_aula.periodo_id;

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
    where v_periodo.status = 'aberto' and t.usuario_id = v_usuario and t.ativa
      and not exists (select 1 from public.relatorios_turma r where r.aula_id = v_aula.id and r.turma_id = t.id)
  )
  select jsonb_build_object(
    'aula', jsonb_build_object('id', v_aula.id, 'numero', v_aula.numero, 'data', v_aula.data,
                               'periodo_id', v_aula.periodo_id,
                               'sem_aula', v_aula.sem_aula, 'observacao', v_aula.observacao),
    'periodo', jsonb_build_object('id', v_periodo.id, 'nome', v_periodo.nome,
                                  'data_inicio', v_periodo.data_inicio, 'data_fim', v_periodo.data_fim,
                                  'status', v_periodo.status, 'fechado_em', v_periodo.fechado_em),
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

-- ------------------------------------------------------------------ PATCH /lessons/:id/no-class
create or replace function public.definir_sem_aula(p_aula_id uuid, p_sem_aula boolean, p_observacao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_aula public.aulas;
  v_status text;
  v_observacao text := nullif(btrim(coalesce(p_observacao, '')), '');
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

  if coalesce(p_sem_aula, false) then
    if v_observacao is null or char_length(v_observacao) < 3 then
      raise exception 'Escreva na observação por que não houve aula (pelo menos 3 letras).'
        using errcode = 'P0001', hint = 'observacao_obrigatoria';
    end if;
    if char_length(v_observacao) > 300 then
      raise exception 'A observação pode ter no máximo 300 caracteres.'
        using errcode = 'P0001', hint = 'observacao_longa';
    end if;
    if exists (select 1 from public.relatorios_turma r where r.aula_id = v_aula.id) then
      raise exception 'A aula tem lançamentos: apague os lançamentos das turmas antes de marcar que não houve aula.'
        using errcode = 'P0001', hint = 'aula_com_lancamentos';
    end if;
    update public.aulas a set sem_aula = true, observacao = v_observacao where a.id = v_aula.id;
  else
    update public.aulas a set sem_aula = false, observacao = null where a.id = v_aula.id;
  end if;

  return public.relatorio_da_aula(p_aula_id);
end;
$$;

-- ------------------------------------------------------------------ gastos
-- POST/PUT/DELETE /expenses: data não futura e DENTRO de um período de aulas cadastrado (senão 400
-- despesa_sem_periodo); período aberto (senão 403); tipo existente e ATIVO ao lançar ou trocar.
create or replace function public.validar_despesa()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_periodo public.periodos_aula;
begin
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Gasto que já está num período fechado não muda nem sai.
  if tg_op in ('UPDATE', 'DELETE') then
    if exists (select 1 from public.periodos_aula p where p.id = old.periodo_id and p.status = 'fechado') then
      raise exception 'Período fechado: os gastos dele só podem ser consultados.'
        using errcode = '42501', hint = 'periodo_fechado';
    end if;
    if tg_op = 'DELETE' then return old; end if;
  end if;

  if new.data > public.hoje_ebd() then
    raise exception 'A data do gasto não pode ser futura.' using errcode = 'P0001', hint = 'despesa_futura';
  end if;

  select * into v_periodo from public.periodos_aula p
  where p.usuario_id = new.usuario_id and new.data between p.data_inicio and p.data_fim;
  if not found then
    raise exception 'Nenhum período de aulas inclui %. Cadastre ou ajuste o período na tela de Relatórios.',
      to_char(new.data, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'despesa_sem_periodo';
  end if;
  if v_periodo.status = 'fechado' then
    raise exception 'O período "%" está fechado: escolha uma data de um período aberto.', v_periodo.nome
      using errcode = '42501', hint = 'periodo_fechado';
  end if;
  new.periodo_id := v_periodo.id;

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

comment on table public.despesas is 'Gastos da escola (expenses). Saldo = ofertas − despesas do mesmo período de aulas. A data precisa cair num período cadastrado; período fechado não recebe, altera nem exclui despesas.';

-- ------------------------------------------------------------------ GET /financial/balance
-- Balanço = ofertas lançadas − despesas.
-- - Com p_trimestre_id (nome LEGADO do parâmetro = id do PERÍODO de aulas; tela de Relatórios):
--   SÓ aquele período.
-- - Sem período: a faixa de datas p_inicio..p_fim (padrão = período atual ou o último que já
--   começou; sem nenhum período, o mês atual).
create or replace function public.balanco(p_trimestre_id uuid default null, p_inicio date default null, p_fim date default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_hoje date := public.hoje_ebd();
  v_periodo public.periodos_aula;
  v_padrao public.periodos_aula;
  v_inicio date;
  v_fim date;
  v_ofertas numeric(12, 2);
  v_despesas numeric(12, 2);
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;

  if p_trimestre_id is not null then
    select * into v_periodo from public.periodos_aula p where p.id = p_trimestre_id and p.usuario_id = v_usuario;
    if not found then
      raise exception 'Período de aulas não encontrado.' using errcode = 'P0001', hint = 'periodo_inexistente';
    end if;
    v_inicio := v_periodo.data_inicio;
    v_fim := v_periodo.data_fim;
    select coalesce(sum(r.oferta), 0) into v_ofertas
    from public.relatorios_turma r join public.aulas a on a.id = r.aula_id
    where a.periodo_id = v_periodo.id;
    select coalesce(sum(d.valor), 0) into v_despesas
    from public.despesas d where d.periodo_id = v_periodo.id;
  else
    if p_inicio is null or p_fim is null then
      select * into v_padrao from public.periodos_aula p
      where p.usuario_id = v_usuario and p.data_inicio <= v_hoje
      order by p.data_inicio desc limit 1;
    end if;
    v_inicio := coalesce(p_inicio, v_padrao.data_inicio, date_trunc('month', v_hoje)::date);
    v_fim := coalesce(p_fim, v_padrao.data_fim, (date_trunc('month', v_hoje) + interval '1 month' - interval '1 day')::date);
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
    'periodo_id', v_periodo.id,
    'inicio', v_inicio,
    'fim', v_fim,
    'ofertas', v_ofertas,
    'despesas', v_despesas,
    'saldo', v_ofertas - v_despesas
  );
end;
$$;

-- ------------------------------------------------------------------ presença (Home)
-- Presença = presentes ÷ matriculados das aulas lançadas na faixa de datas (padrão = período atual
-- ou o último que já começou; sem nenhum período, o mês atual), por turma.
create or replace function public.presenca(p_inicio date default null, p_fim date default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_hoje date := public.hoje_ebd();
  v_padrao public.periodos_aula;
  v_inicio date;
  v_fim date;
  v_turmas jsonb;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null then
    select * into v_padrao from public.periodos_aula p
    where p.usuario_id = v_usuario and p.data_inicio <= v_hoje
    order by p.data_inicio desc limit 1;
  end if;
  v_inicio := coalesce(p_inicio, v_padrao.data_inicio, date_trunc('month', v_hoje)::date);
  v_fim := coalesce(p_fim, v_padrao.data_fim, (date_trunc('month', v_hoje) + interval '1 month' - interval '1 day')::date);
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

-- ------------------------------------------------------------------ segurança
alter policy "dono le os trimestres" on public.periodos_aula rename to "dono le os periodos";
alter policy "dono cria trimestres" on public.periodos_aula rename to "dono cria periodos";
alter policy "dono altera trimestres" on public.periodos_aula rename to "dono altera periodos";
create policy "dono exclui periodos" on public.periodos_aula for delete to authenticated
  using ((select auth.uid()) = usuario_id);

-- O app escolhe nome, datas e status; não troca o dono, o fechado_em nem o legado ano/numero.
revoke all on public.periodos_aula from anon, authenticated;
grant select, delete on public.periodos_aula to authenticated;
grant insert (nome, data_inicio, data_fim) on public.periodos_aula to authenticated;
grant update (nome, data_inicio, data_fim, status) on public.periodos_aula to authenticated;

revoke execute on function public.validar_periodo() from public, anon, authenticated;

commit;
