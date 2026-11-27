-- A aula nasce sem data (planejada no período, migration 20261126174857_aulas_planejadas_no_periodo);
-- a data é informada no lançamento.
alter table public.aulas alter column data drop not null;
