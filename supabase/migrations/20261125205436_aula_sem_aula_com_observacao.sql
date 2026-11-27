-- Migration aplicada no projeto Supabase (versão 20261125205436, nome aula_sem_aula_com_observacao).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Dia sem aula (cards de UI/UX do relatório).
-- A aula (o dia do relatório) pode ser marcada como "não houve aula" com uma OBSERVAÇÃO
-- obrigatória (o motivo). Esse dia não recebe lançamentos e não conta nas somas.

alter table public.aulas
  add column sem_aula boolean not null default false,
  add column observacao text,
  add constraint aulas_observacao_sem_aula check (sem_aula = (observacao is not null)),
  add constraint aulas_observacao_tamanho check (observacao is null or char_length(observacao) between 3 and 300);

comment on column public.aulas.sem_aula is 'true = neste dia não houve aula (desconsiderado nos lançamentos e nas somas).';
comment on column public.aulas.observacao is 'Motivo de não ter havido aula neste dia (obrigatório quando sem_aula = true).';

-- Dia sem aula não recebe lançamento de turma (vale para qualquer caminho de gravação).
create function public.travar_lancamento_sem_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.aulas a where a.id = new.aula_id and a.sem_aula) then
    raise exception 'Neste dia não houve aula: desfaça o "Não houve aula" para lançar.'
      using errcode = 'P0001', hint = 'aula_sem_aula';
  end if;
  return new;
end;
$$;

create trigger relatorios_turma_travar_sem_aula
  before insert or update on public.relatorios_turma
  for each row execute function public.travar_lancamento_sem_aula();

-- GET /lessons/:id/reports: agora a aula traz sem_aula e observacao.
create or replace function public.relatorio_da_aula(p_aula_id uuid)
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
                               'trimestre_id', v_aula.trimestre_id,
                               'sem_aula', v_aula.sem_aula, 'observacao', v_aula.observacao),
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

-- PATCH /lessons/:id/no-class: marca (com a observação obrigatória) ou desfaz o "não houve aula".
-- Só marca aula SEM lançamentos (senão 400 aula_com_lancamentos: apague os lançamentos das
-- turmas antes). Trimestre fechado → 403. Devolve relatorio_da_aula.
create function public.definir_sem_aula(p_aula_id uuid, p_sem_aula boolean, p_observacao text default null)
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
  select t.status into v_status from public.trimestres t where t.id = v_aula.trimestre_id for share;
  if v_status = 'fechado' then
    raise exception 'Trimestre fechado: os lançamentos só podem ser consultados.'
      using errcode = '42501', hint = 'trimestre_fechado';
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

revoke execute on function public.travar_lancamento_sem_aula() from public, anon, authenticated;
revoke execute on function public.definir_sem_aula(uuid, boolean, text) from public, anon;
grant execute on function public.definir_sem_aula(uuid, boolean, text) to authenticated;
