/**
 * REGRA — balanço e gastos (Supabase)
 *
 * Banco (migrations `..._balanco_e_despesas.sql` e `..._periodos_de_aula.sql`): `tipos_despesa` →
 * `despesas`, cada despesa ligada ao PERÍODO DE AULAS da sua data. Cada conta só vê os próprios
 * dados (RLS). As "rotas" dos cards "(Balanço e gasto)" do Trello:
 *
 * Tipos de despesa (Perfil → Cadastros especiais → Tipos de despesa)
 * - GET /expense-types?is_active=true → `select` em `tipos_despesa` (carregados ao logar; o
 *   formulário de gastos mostra só os ativos).
 * - POST /expense-types → `insert { nome }`: nome obrigatório (2 a 40 letras) e único na conta
 *   sem diferenciar maiúsculas (repetido → 409, 23505).
 * - PUT /expense-types/:id → `update { nome }`.
 * - PATCH /expense-types/:id/status → `update { ativo }`. Excluir só tipo sem despesas (a FK
 *   bloqueia, 23503); com despesas, inativar.
 * - Toda conta começa com "Revistas", "Insumos" e "Outros" (os tipos que eram fixos no app).
 *
 * Gastos (Relatórios → botão "Gastos" → /relatorios/gastos)
 * - GET /expenses?lesson_period_id= | ?start_date=&end_date= → `select` em `despesas` com o nome
 *   do tipo (`tipos_despesa(nome)`), filtrando por período de aulas OU por faixa de datas.
 * - POST /expenses → `insert { nome, tipo_despesa_id, descricao?, valor, data }`: valor > 0,
 *   tipo existente e ATIVO, data não futura. O período NÃO é escolhido pelo app: o banco o
 *   preenche pela data. A data PRECISA cair num período cadastrado (senão 400, hint
 *   `despesa_sem_periodo`: "Cadastre ou ajuste o período de aulas"). Data de período já
 *   encerrado = retroativo, com o pop-up "Deseja realizar lançamentos retroativos?".
 * - PUT /expenses/:id e DELETE /expenses/:id → `update` / `delete`.
 * - Período FECHADO não recebe, altera nem exclui gastos → 403 (hint `periodo_fechado`),
 *   inclusive mover um gasto para um período fechado.
 *
 * Balanço e presença
 * - GET /financial/balance → `rpc('balanco')` = ofertas lançadas − gastos.
 *   - Com o id do período (card de balanço dos Relatórios): SÓ aquele período, sem somar outros.
 *     (O parâmetro chama `p_trimestre_id` por legado: o banco não removeu o nome antigo.)
 *   - Com `p_inicio`/`p_fim` (Home: dia, semana, mês, período de aulas, ano ou faixa de datas).
 * - Presença da Home → `rpc('presenca')`: presentes ÷ matriculados por turma no intervalo.
 * - Faixa de datas: data inicial ≤ data final (o banco recusa o contrário, hint `periodo_invalido`).
 */
import type { PostgrestError } from '@supabase/supabase-js';

import { isoDate, periodoDaData, type Intervalo, type PeriodoAula } from '@/data/relatorio';
import { mensagemDoBanco } from '@/data/turmas';
import type { DespesaRow, Json, TipoDespesaRow } from '@/lib/database.types';

export type TipoDespesa = { id: string; nome: string; ativo: boolean };

export type Gasto = {
  id: string;
  /** Nome da conta, ex.: "Revistas do 1º semestre". */
  nome: string;
  tipoId: string;
  /** Nome do tipo de despesa (vem junto do GET /expenses). */
  tipoNome: string;
  /** O que é a conta, em detalhe ('' = sem descrição). */
  descricao: string;
  /** Valor em reais. */
  valor: number;
  /** Data do lançamento, "AAAA-MM-DD". Define o período de aulas abatido. */
  data: string;
  periodoId: string;
};

export type DadosGasto = Pick<Gasto, 'nome' | 'tipoId' | 'descricao' | 'valor' | 'data'>;

/** Filtro da lista de gastos: um período de aulas (padrão) ou uma faixa de datas. */
export type FiltroGastos = { periodoId: string } | { intervalo: Intervalo };

export type Balanco = { inicio: string; fim: string; ofertas: number; despesas: number; saldo: number };

export type PresencaDaTurma = { turmaId: string; presentes: number; matriculados: number; aulas: number };

/** Soma dos valores (arredondada em centavos). */
export const totalGastos = (lista: Pick<Gasto, 'valor'>[]) =>
  Math.round(lista.reduce((s, g) => s + g.valor, 0) * 100) / 100;

/** Gastos mais recentes primeiro. */
export const ordemDosGastos = (a: Gasto, b: Gasto) =>
  a.data === b.data ? a.nome.localeCompare(b.nome, 'pt-BR') : b.data.localeCompare(a.data);

/** Tipos ativos primeiro, depois por nome. */
export const ordemDosTipos = (a: TipoDespesa, b: TipoDespesa) =>
  Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR');

/**
 * Situação da data escolhida para o gasto: o período de aulas que a contém, o erro (data
 * futura, nenhum período cadastrado nessa data, período fechado) e se é retroativo (período
 * que já terminou).
 */
export function situacaoDaData(
  data: string,
  periodos: PeriodoAula[],
  hoje = new Date(),
): { erro: 'futura' | 'sem_periodo' | 'fechado' | null; retroativo: boolean; periodo: PeriodoAula | undefined } {
  const h = isoDate(hoje);
  const periodo = periodoDaData(data, periodos);
  if (data > h) return { erro: 'futura', retroativo: false, periodo };
  if (!periodo) return { erro: 'sem_periodo', retroativo: false, periodo };
  if (periodo.status === 'fechado') return { erro: 'fechado', retroativo: true, periodo };
  return { erro: null, retroativo: periodo.fim < h, periodo };
}

/** Erro da faixa de datas (data inicial depois da final), ou null. */
export const erroDoIntervalo = ({ inicio, fim }: Intervalo) =>
  inicio > fim ? 'A data inicial precisa ser anterior ou igual à data final.' : null;

// ---------------------------------------------------------------------------
// Banco ↔ app
// ---------------------------------------------------------------------------

export const tipoDaLinha = (l: Pick<TipoDespesaRow, 'id' | 'nome' | 'ativo'>): TipoDespesa => ({
  id: l.id,
  nome: l.nome,
  ativo: l.ativo,
});

/** Linha de `despesas` com o tipo embutido (`select('*, tipos_despesa(nome)')`). */
export type LinhaGasto = DespesaRow & { tipos_despesa: { nome: string } | null };

export const gastoDaLinha = (l: LinhaGasto): Gasto => ({
  id: l.id,
  nome: l.nome,
  tipoId: l.tipo_despesa_id,
  tipoNome: l.tipos_despesa?.nome ?? '',
  descricao: l.descricao ?? '',
  valor: Number(l.valor),
  data: l.data,
  periodoId: l.periodo_id,
});

export const gastoParaBanco = (d: DadosGasto) => ({
  nome: d.nome.trim(),
  tipo_despesa_id: d.tipoId,
  descricao: d.descricao.trim() || null,
  valor: d.valor,
  data: d.data,
});

export function balancoDoJson(json: Json): Balanco {
  const b = json as { inicio: string; fim: string; ofertas: number; despesas: number; saldo: number };
  return {
    inicio: b.inicio,
    fim: b.fim,
    ofertas: Number(b.ofertas),
    despesas: Number(b.despesas),
    saldo: Number(b.saldo),
  };
}

export function presencaDoJson(json: Json): PresencaDaTurma[] {
  const p = json as { turmas: { turma_id: string; presentes: number; matriculados: number; aulas: number }[] };
  return p.turmas.map((t) => ({
    turmaId: t.turma_id,
    presentes: t.presentes,
    matriculados: t.matriculados,
    aulas: t.aulas,
  }));
}

/** Traduz o erro do banco para as telas de gastos e de tipos de despesa. */
export function mensagemDoGasto(erro: PostgrestError | null, item: 'gasto' | 'tipo de despesa' | 'balanço'): string {
  if (item === 'tipo de despesa' && erro?.code === '23503') {
    return 'Há gastos com este tipo: inative em vez de excluir.';
  }
  if (item === 'gasto' && erro?.code === '23514') return 'Confira o valor (maior que zero) e os demais campos.';
  // Regras do banco (data futura, sem período, tipo inativo, período fechado, faixa inválida): mensagem pronta.
  if (erro?.code === 'P0001' || erro?.hint === 'periodo_fechado') return erro.message;
  const mensagem = mensagemDoBanco(erro, item);
  // Consulta (balanço/presença) que falhou por outro motivo: não é "salvar".
  return item === 'balanço' && mensagem.startsWith('Não foi possível salvar')
    ? 'Não foi possível carregar os números. Tente novamente.'
    : mensagem;
}
