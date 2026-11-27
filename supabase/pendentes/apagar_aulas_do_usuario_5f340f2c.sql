-- Apaga TODOS os relatórios (lançamentos das turmas + chamada) e as AULAS da conta
-- 5f340f2c-c466-4c9b-b938-dd0450d894bc. Pedido da usuária em 2026-11-26.
-- Rodar no SQL Editor do Supabase (projeto emuinmqcjrhndgdttjyf).
--
-- O que NÃO é apagado: períodos de aulas, gastos, tipos de despesa, turmas, alunos e o usuário.
-- No SQL Editor não há usuário logado (auth.uid() = null), então as travas de período
-- fechado e de "aula com lançamentos" não bloqueiam a limpeza (é o mesmo caminho da
-- exclusão de conta).

-- ------------------------------------------------------------------ 1) CONFERIR antes
-- Rode só este SELECT primeiro e veja se os números batem com o que você espera apagar.
select
  (select count(*) from public.aulas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as aulas,
  (select count(*) from public.relatorios_turma where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as lancamentos_das_turmas,
  (select count(*) from public.presencas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as linhas_da_chamada,
  (select count(*) from public.periodos_aula where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as periodos_mantidos,
  (select count(*) from public.despesas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as gastos_mantidos;

-- ------------------------------------------------------------------ 2) APAGAR
-- Depois de conferir, selecione e rode este bloco (tudo numa transação).
begin;

-- Lançamentos das turmas; a chamada (presencas) sai junto pela FK "on delete cascade".
delete from public.relatorios_turma
where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc';

-- As aulas (inclusive as marcadas "não houve aula").
delete from public.aulas
where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc';

-- Conferência: os três primeiros precisam dar 0.
select
  (select count(*) from public.aulas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as aulas,
  (select count(*) from public.relatorios_turma where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as lancamentos_das_turmas,
  (select count(*) from public.presencas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as linhas_da_chamada,
  (select count(*) from public.periodos_aula where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as periodos_mantidos,
  (select count(*) from public.despesas where usuario_id = '5f340f2c-c466-4c9b-b938-dd0450d894bc') as gastos_mantidos;

commit;
