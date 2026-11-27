/**
 * REGRA — relatório por aula e PERÍODOS DE AULAS (Supabase)
 *
 * Banco (migrations `..._relatorios_por_aula_e_trimestres.sql` e `..._periodos_de_aula.sql`):
 * `periodos_aula` → `aulas` → `relatorios_turma` (um lançamento por turma na aula) → `presencas`
 * (a chamada). Cada conta só vê os próprios dados (RLS). As "rotas" dos cards do Trello:
 *
 * Períodos de aulas (antes: 4 trimestres fixos por ano)
 * - GET /lesson-periods → `select` em `periodos_aula` (mais recente primeiro), com o status
 *   (`aberto` = OPEN / `fechado` = CLOSED).
 * - POST /lesson-periods → `insert { nome, data_inicio, data_fim }`: nome 2–40 letras, início ≤ fim
 *   e SEM dias em comum com outro período da conta (409, 23P01). Pode ser futuro (planejar o
 *   próximo); as aulas e os gastos é que não podem ter data futura. Nada é criado sozinho.
 * - PUT /lesson-periods/:id → `update { nome, data_inicio, data_fim }`: só aberto; as aulas e os
 *   gastos do período precisam continuar dentro das novas datas (hint `periodo_com_dados_fora`).
 * - PATCH /lesson-periods/:id/status → `update { status }`. Fechar só depois da data final;
 *   reabrir é permitido. Fechado = só consulta (aulas, lançamentos e gastos travados).
 * - DELETE /lesson-periods/:id → só aberto e sem aulas nem gastos (a FK recusa, 23503).
 * - Os trimestres que existiam viraram períodos com as mesmas datas ("4º trimestre de 2026").
 *
 * Aulas PLANEJADAS (migration `..._aulas_planejadas_no_periodo`)
 * - O período nasce com a QUANTIDADE de aulas (obrigatória): `rpc('criar_periodo_com_aulas')`
 *   cria o período e as aulas numeradas (Aula 01..N) SEM data, numa transação. No máximo uma
 *   aula por dia do período (e 100). Editar o período muda a quantidade: a mais = `insert
 *   { periodo_id }` (o banco numera), a menos = exclui as ÚLTIMAS, só se estiverem vazias.
 * - O número é FIXO (antes vinha da ordem das datas); excluir uma aula sobe as seguintes.
 * - A DATA da aula é informada no lançamento (obrigatória para salvar): dentro do período, não
 *   futura, sem repetir e na ordem dos números (a Aula 03 entre a 02 e a 04 — hint
 *   `aula_fora_de_ordem`). Lançar uma aula com alguma anterior ainda não lançada pede
 *   confirmação (pop-up), mas é permitido.
 * - GET /lesson-periods/:id/lessons → `select` em `aulas` do período. Excluir: só aula sem
 *   lançamentos.
 *
 * Lançamentos (relatório da aula)
 * - GET /lessons/:id/reports → `rpc('relatorio_da_aula')`: cada turma da aula e o objeto
 *   `totais` (Relatório Final do Dia: matriculados, presentes, visitantes, total, bíblias,
 *   revistas e oferta). Turma ainda sem lançamento (período aberto, turma ativa) vem com os
 *   matriculados pré-calculados = alunos ativos da turma agora, e a chamada sem presenças.
 * - PUT /lessons/:id/reports → `rpc('lancar_aula', { p_data, p_lancamentos })`: grava a data
 *   da aula e chama `salvar_relatorio_da_aula`, numa transação. No primeiro
 *   lançamento da turma o banco guarda o SNAPSHOT da chamada (alunos ativos naquele momento):
 *   matriculados = tamanho da chamada e não muda com matrículas/transferências futuras;
 *   presentes = alunos marcados. Valores ≥ 0. Período fechado → 403 (hint `periodo_fechado`).
 *   O app não grava direto nas tabelas de lançamento (sem permissão): só pela função.
 * - Turma sem nada preenchido na tela = sem lançamento (apagar o que havia).
 *
 * Dia sem aula (migration `..._aula_sem_aula_com_observacao`)
 * - PATCH /lessons/:id/no-class → `rpc('lancar_sem_aula', { p_data, p_observacao })` (data +
 *   `definir_sem_aula`; desfazer = `definir_sem_aula` com `p_sem_aula: false`): marca
 *   que naquele dia não houve aula, com a OBSERVAÇÃO (motivo) obrigatória (3 a 300 caracteres),
 *   gravada em `aulas.observacao` (+ `aulas.sem_aula`). Só para aula SEM lançamentos (senão 400,
 *   hint `aula_com_lancamentos`: apagar os lançamentos das turmas antes). `p_sem_aula: false`
 *   desfaz. Dia sem aula não recebe lançamento (gatilho, hint `aula_sem_aula`), não conta como
 *   aula pendente/incompleta e é ignorado no filtro "dia" da Home. Período fechado → 403.
 * - Somas (Home, resumo do período, por turma) usam todos os lançamentos gravados, inclusive
 *   de turmas desativadas depois.
 */
import type { PostgrestError } from '@supabase/supabase-js';

import type { Periodo } from '@/data/mock';
import { mensagemDoBanco } from '@/data/turmas';
import type { AulaRow, Json, PeriodoAulaRow, RelatorioTurmaRow } from '@/lib/database.types';

export type StatusPeriodo = 'aberto' | 'fechado';

/** Período de aulas cadastrado (nome e datas definidos na tela de Relatórios). */
export type PeriodoAula = {
  id: string;
  nome: string;
  /** "AAAA-MM-DD" (inclusive). */
  inicio: string;
  /** "AAAA-MM-DD" (inclusive). */
  fim: string;
  status: StatusPeriodo;
  /** ISO 8601 (null = aberto). */
  fechadoEm: string | null;
};

/** O que o app grava de um período (POST/PUT /lesson-periods). */
export type DadosPeriodo = Pick<PeriodoAula, 'nome' | 'inicio' | 'fim'> & {
  /** Quantidade de aulas do período (obrigatória). */
  quantidadeAulas: number;
};

export type Aula = {
  id: string;
  periodoId: string;
  /** Número FIXO da aula no período (Aula 01..N, dado ao criar). */
  numero: number;
  /** "AAAA-MM-DD"; null = aula planejada, a data vem no lançamento. */
  data: string | null;
  /** Neste dia não houve aula (não recebe lançamentos). */
  semAula: boolean;
  /** Motivo de não ter havido aula (preenchido quando `semAula`). */
  observacao: string | null;
};

/** Os 6 números do lançamento de uma turma (o total = presentes + visitantes é calculado). */
export type Lancamento = {
  /** Alunos da chamada (snapshot dos ativos da turma no primeiro lançamento). */
  matriculados: number;
  /** Alunos marcados como presentes na chamada. */
  presentes: number;
  visitantes: number;
  biblias: number;
  revistas: number;
  /** Valor em reais. */
  ofertas: number;
};

/** Lançamento gravado de uma turma numa aula. */
export type RelatorioTurma = Lancamento & { id: string; aulaId: string; turmaId: string };

/** Linha da chamada: um aluno e se ele estava presente. */
export type Presenca = { alunoId: string; nome: string; presente: boolean };

/** Uma turma na tela de lançamento da aula. */
export type LinhaDaAula = Lancamento & {
  turmaId: string;
  nome: string;
  ativa: boolean;
  /** `false` = ainda sem lançamento (números pré-calculados). */
  lancado: boolean;
  chamada: Presenca[];
};

/** GET /lessons/:id/reports. */
export type RelatorioDaAula = {
  aula: Aula;
  periodo: PeriodoAula;
  turmas: LinhaDaAula[];
  /** Relatório Final do Dia (só turmas lançadas). */
  totais: Totais;
  /** Lançamentos gravados desta aula (para atualizar as listas). */
  relatorios: RelatorioTurma[];
};

/** PUT /lessons/:id/reports: o que gravar de cada turma. */
export type LancamentoParaSalvar =
  | { turmaId: string; remover: true }
  | {
      turmaId: string;
      remover?: false;
      /** Ids dos alunos presentes (precisam estar na chamada). */
      presentes: string[];
      visitantes: number;
      biblias: number;
      revistas: number;
      ofertas: number;
    };

export type TurmaRelatorio = { id: string; nome: string };

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Data local no formato "AAAA-MM-DD" (strings nesse formato podem ser comparadas com < e >). */
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isoDate(d) === iso ? d : null;
}

export const hojeIso = () => isoDate(new Date());

/** Soma (ou subtrai) dias de uma data "AAAA-MM-DD". */
export function somarDias(iso: string, dias: number): string {
  const d = parseIsoDate(iso)!;
  d.setDate(d.getDate() + dias);
  return isoDate(d);
}

/** Soma meses de uma data "AAAA-MM-DD" (no dia 1 do mês). */
const primeiroDoMes = (iso: string, meses = 0) => {
  const d = parseIsoDate(iso)!;
  return isoDate(new Date(d.getFullYear(), d.getMonth() + meses, 1));
};

/** "08" */
export const diaDoMes = (iso: string) => iso.slice(8, 10);
/** "nov" */
export const mesCurto = (iso: string) => MESES_CURTOS[Number(iso.slice(5, 7)) - 1];
/** "8 de novembro" */
export const dataPorExtenso = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
/** "08/11/2026" */
export const dataNumerica = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** "domingo" */
export const diaDaSemana = (iso: string) => DIAS_DA_SEMANA[parseIsoDate(iso)?.getDay() ?? 0];

/** "AAAA-MM-DD" → "DD / MM / AAAA" (campo com máscara de data). */
export const mascararIso = (iso: string) => `${iso.slice(8, 10)} / ${iso.slice(5, 7)} / ${iso.slice(0, 4)}`;

/** "DD / MM / AAAA" → "AAAA-MM-DD" (null se incompleta ou inválida). */
export function isoDaMascara(texto: string): string | null {
  const d = texto.replace(/\D/g, '');
  if (d.length !== 8) return null;
  const iso = `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
  return parseIsoDate(iso) && Number(d.slice(4, 8)) >= 2000 && Number(d.slice(4, 8)) <= 2100 ? iso : null;
}

// ---------------------------------------------------------------------------
// Períodos de aulas
// ---------------------------------------------------------------------------

/** "01/10/2026 a 31/12/2026" */
export const datasDoPeriodo = (p: Pick<PeriodoAula, 'inicio' | 'fim'>) => descricaoDoIntervalo({ inicio: p.inicio, fim: p.fim });

/** Mais recente (data inicial maior) primeiro. */
export const ordemDosPeriodos = (a: PeriodoAula, b: PeriodoAula) => b.inicio.localeCompare(a.inicio);

/** Período que contém a data (os períodos não se sobrepõem). */
export const periodoDaData = (iso: string, periodos: PeriodoAula[]) =>
  periodos.find((p) => p.inicio <= iso && iso <= p.fim);

/**
 * Período "atual": o que contém hoje; senão o último que já começou; senão o próximo a começar.
 * (Padrão da tela de Relatórios e dos filtros.)
 */
export function periodoAtual(periodos: PeriodoAula[], hoje = new Date()): PeriodoAula | undefined {
  const h = isoDate(hoje);
  const comecados = periodos.filter((p) => p.inicio <= h).sort(ordemDosPeriodos);
  return periodoDaData(h, periodos) ?? comecados[0] ?? [...periodos].sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
}

export type SituacaoPeriodo = 'futuro' | 'andamento' | 'encerrado';

export function situacaoDoPeriodo(p: Pick<PeriodoAula, 'inicio' | 'fim'>, hoje = new Date()): SituacaoPeriodo {
  const h = isoDate(hoje);
  if (p.inicio > h) return 'futuro';
  return p.fim >= h ? 'andamento' : 'encerrado';
}

/** O fechamento só é liberado depois da data final. */
export const podeFecharPeriodo = (p: Pick<PeriodoAula, 'fim'>, hoje = new Date()) => isoDate(hoje) > p.fim;

/** Período fechado = só consulta (relatório e gastos). */
export const periodoFechado = (id: string, periodos: PeriodoAula[]) =>
  periodos.find((p) => p.id === id)?.status === 'fechado';

export const NOME_PERIODO_MIN = 2;
export const NOME_PERIODO_MAX = 40;

/** Período que tem dias em comum com estas datas (o banco também recusa). */
export const periodoSobreposto = (
  { inicio, fim }: Pick<PeriodoAula, 'inicio' | 'fim'>,
  periodos: PeriodoAula[],
  ignorarId?: string,
) => periodos.find((p) => p.id !== ignorarId && p.inicio <= fim && inicio <= p.fim);

/** Erros do formulário de período (`null` = pode salvar). */
export function errosDoPeriodo(
  dados: { nome: string; inicio: string | null; fim: string | null },
  periodos: PeriodoAula[],
  editandoId?: string,
): { nome: string | null; datas: string | null } {
  const nome = dados.nome.trim();
  const erroNome =
    nome.length < NOME_PERIODO_MIN
      ? 'Dê um nome ao período (pelo menos 2 letras).'
      : nome.length > NOME_PERIODO_MAX
        ? `O nome pode ter no máximo ${NOME_PERIODO_MAX} caracteres.`
        : null;
  let erroDatas: string | null = null;
  if (!dados.inicio || !dados.fim) erroDatas = 'Informe a data inicial e a final (datas válidas).';
  else if (dados.inicio > dados.fim) erroDatas = 'A data inicial precisa ser anterior ou igual à data final.';
  else {
    const outro = periodoSobreposto({ inicio: dados.inicio, fim: dados.fim }, periodos, editandoId);
    if (outro) erroDatas = `Tem dias em comum com "${outro.nome}" (${datasDoPeriodo(outro)}).`;
  }
  return { nome: erroNome, datas: erroDatas };
}

/**
 * Sugestão para um período novo: começa no dia seguinte ao último cadastrado (ou no 1º dia do
 * mês atual, se não houver nenhum) e dura 3 meses.
 */
export function sugestaoDePeriodo(periodos: PeriodoAula[], hoje = new Date()): Pick<PeriodoAula, 'inicio' | 'fim'> {
  const ultimo = periodos.reduce<string | null>((maior, p) => (!maior || p.fim > maior ? p.fim : maior), null);
  const inicio = ultimo ? somarDias(ultimo, 1) : primeiroDoMes(isoDate(hoje));
  return { inicio, fim: somarDias(primeiroDoMes(inicio, 3), -1) };
}

// ---------------------------------------------------------------------------
// Aulas
// ---------------------------------------------------------------------------

/** "Aula 03" */
export const nomeDaAula = (a: Pick<Aula, 'numero'>) => `Aula ${pad(a.numero)}`;

/** Aulas do período pelo número (Aula 01 primeiro). */
export const aulasDoPeriodo = (periodoId: string, aulas: Aula[]) =>
  aulas.filter((a) => a.periodoId === periodoId).sort((a, b) => a.numero - b.numero);

/** "8 de novembro" ou "sem data" (aula planejada). */
export const dataDaAulaPorExtenso = (a: Pick<Aula, 'data'>) => (a.data ? dataPorExtenso(a.data) : 'sem data');

/** Dias do intervalo (inclusive). */
export const diasEntre = (inicio: string, fim: string) =>
  Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000) + 1;

/** Domingos do intervalo (sugestão para a quantidade de aulas). */
export function domingosEntre(inicio: string, fim: string): number {
  const d = parseIsoDate(inicio);
  if (!d || inicio > fim) return 0;
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  let n = 0;
  while (isoDate(d) <= fim) {
    n++;
    d.setDate(d.getDate() + 7);
  }
  return n;
}

export const MAX_AULAS_POR_PERIODO = 100;

/** Máximo de aulas de um período: uma por dia (e no máximo 100). */
export const limiteDeAulas = (p: Pick<PeriodoAula, 'inicio' | 'fim'>) =>
  Math.max(0, Math.min(diasEntre(p.inicio, p.fim), MAX_AULAS_POR_PERIODO));

/** A aula já foi lançada (alguma turma) ou marcada como "não houve aula". */
export const aulaLancada = (a: Aula, relatorios: Pick<RelatorioTurma, 'aulaId'>[]) =>
  a.semAula || relatorios.some((r) => r.aulaId === a.id);

/** Aulas ANTERIORES (número menor) ainda não lançadas — pop-up de aviso antes de lançar. */
export const aulasAnterioresPendentes = (aula: Aula, aulas: Aula[], relatorios: Pick<RelatorioTurma, 'aulaId'>[]) =>
  aulasDoPeriodo(aula.periodoId, aulas).filter((a) => a.numero < aula.numero && !aulaLancada(a, relatorios));

/**
 * Menor quantidade de aulas que o período pode ter na edição: a última aula com data, lançamento
 * ou "não houve aula" não pode ser removida (só as últimas vazias saem).
 */
export function minimoDeAulas(periodoId: string, aulas: Aula[], relatorios: Pick<RelatorioTurma, 'aulaId'>[]): number {
  return aulasDoPeriodo(periodoId, aulas).reduce(
    (maior, a) => (a.data || aulaLancada(a, relatorios) ? Math.max(maior, a.numero) : maior),
    0,
  );
}

/** Erro da quantidade de aulas digitada (`null` = pode). */
export function erroDaQuantidadeDeAulas(
  quantidade: number | null,
  datas: Pick<PeriodoAula, 'inicio' | 'fim'> | null,
  minimo = 0,
): string | null {
  if (!quantidade || quantidade < 1) return 'Informe a quantidade de aulas do período (pelo menos 1).';
  if (datas) {
    const limite = limiteDeAulas(datas);
    if (quantidade > limite) {
      return limite < MAX_AULAS_POR_PERIODO
        ? `O período tem ${limite} ${limite === 1 ? 'dia' : 'dias'}: cabem no máximo ${limite} ${limite === 1 ? 'aula' : 'aulas'}.`
        : `O período pode ter no máximo ${MAX_AULAS_POR_PERIODO} aulas.`;
    }
  }
  if (quantidade < minimo) {
    return `A Aula ${pad(minimo)} já tem data ou lançamento: a quantidade não pode ser menor que ${minimo}.`;
  }
  return null;
}

/** Datas permitidas para uma aula: dentro do período, até hoje e entre a aula anterior e a seguinte. */
export type LimitesDaData = {
  min: string;
  max: string;
  /** Aula anterior com data (a data precisa ficar depois dela). */
  anterior?: Aula;
  /** Aula seguinte com data (a data precisa ficar antes dela). */
  proxima?: Aula;
};

export function limitesDaDataDaAula(
  aula: Aula,
  periodo: Pick<PeriodoAula, 'inicio' | 'fim'>,
  aulas: Aula[],
  hoje = new Date(),
): LimitesDaData {
  const doPeriodo = aulasDoPeriodo(aula.periodoId, aulas).filter((a) => a.id !== aula.id && a.data);
  const anterior = [...doPeriodo].reverse().find((a) => a.numero < aula.numero);
  const proxima = doPeriodo.find((a) => a.numero > aula.numero);
  const candidatosMin = [periodo.inicio, anterior?.data ? somarDias(anterior.data, 1) : periodo.inicio];
  const candidatosMax = [periodo.fim, isoDate(hoje), proxima?.data ? somarDias(proxima.data, -1) : periodo.fim];
  return {
    min: candidatosMin.reduce((a, b) => (a > b ? a : b)),
    max: candidatosMax.reduce((a, b) => (a < b ? a : b)),
    anterior,
    proxima,
  };
}

/** Erro da data da aula (`null` = pode). Sem data = obrigatória. */
export function erroDaDataDaAula(
  iso: string | null,
  aula: Pick<Aula, 'numero'>,
  limites: LimitesDaData,
  periodo: Pick<PeriodoAula, 'inicio' | 'fim'>,
  hoje = new Date(),
): string | null {
  if (!iso) return 'Informe a data da aula.';
  if (iso < periodo.inicio || iso > periodo.fim) return `A data precisa estar dentro do período (${datasDoPeriodo(periodo)}).`;
  if (iso > isoDate(hoje)) return 'A data da aula não pode ser futura.';
  const { anterior, proxima } = limites;
  if (anterior?.data && iso <= anterior.data) {
    return `A ${nomeDaAula(aula)} precisa ser depois da ${nomeDaAula(anterior)} (${dataNumerica(anterior.data)}).`;
  }
  if (proxima?.data && iso >= proxima.data) {
    return `A ${nomeDaAula(aula)} precisa ser antes da ${nomeDaAula(proxima)} (${dataNumerica(proxima.data)}).`;
  }
  return null;
}

/**
 * Sugestão de data (atalho no calendário): uma semana depois da aula anterior; sem ela, o
 * primeiro domingo permitido. Fora dos limites = sem sugestão.
 */
export function sugestaoDeDataDaAula({ min, max, anterior }: LimitesDaData): string | null {
  if (min > max) return null;
  if (anterior?.data) {
    const semanaDepois = somarDias(anterior.data, 7);
    if (semanaDepois >= min && semanaDepois <= max) return semanaDepois;
  }
  const d = parseIsoDate(min)!;
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return isoDate(d) <= max ? isoDate(d) : null;
}

// ---------------------------------------------------------------------------
// Totais
// ---------------------------------------------------------------------------

export type Totais = Lancamento & { total: number };

/** Total = presentes + visitantes. */
export const totalDe = (l: Pick<Lancamento, 'presentes' | 'visitantes'>) => l.presentes + l.visitantes;

export function somar(lista: Lancamento[]): Totais {
  const soma: Totais = { matriculados: 0, presentes: 0, visitantes: 0, biblias: 0, revistas: 0, ofertas: 0, total: 0 };
  for (const l of lista) {
    soma.matriculados += l.matriculados;
    soma.presentes += l.presentes;
    soma.visitantes += l.visitantes;
    soma.biblias += l.biblias;
    soma.revistas += l.revistas;
    soma.ofertas += l.ofertas;
  }
  soma.total = totalDe(soma);
  // Evita resíduos de ponto flutuante nas somas em reais.
  soma.ofertas = Math.round(soma.ofertas * 100) / 100;
  return soma;
}

/** Presentes ÷ matriculados, em % (null se não houver matriculados). */
export function percentualPresenca(lista: Lancamento[]): number | null {
  const { matriculados, presentes } = somar(lista);
  return matriculados > 0 ? (presentes / matriculados) * 100 : null;
}

export type SituacaoAula = 'completo' | 'parcial' | 'pendente' | 'sem_aula';

export function situacaoDaAula(lancadas: number, turmas: number, semAula = false): SituacaoAula {
  if (semAula) return 'sem_aula';
  if (lancadas === 0) return 'pendente';
  return lancadas >= turmas ? 'completo' : 'parcial';
}

/**
 * Turmas que aparecem numa aula: as que têm lançamento (mesmo desativadas depois) e, no
 * período aberto, as turmas ativas ainda sem lançamento.
 */
export function turmasDaAula(
  aulaId: string,
  aberto: boolean,
  turmas: (TurmaRelatorio & { ativa: boolean })[],
  relatorios: RelatorioTurma[],
): { turma: TurmaRelatorio; lancamento: RelatorioTurma | null }[] {
  const lancadas = relatorios.filter((r) => r.aulaId === aulaId);
  const ids = new Set(lancadas.map((r) => r.turmaId));
  const linhas = turmas
    .filter((t) => ids.has(t.id) || (aberto && t.ativa))
    .map((t) => ({ turma: { id: t.id, nome: t.nome }, lancamento: lancadas.find((r) => r.turmaId === t.id) ?? null }));
  return linhas.sort((a, b) => a.turma.nome.localeCompare(b.turma.nome, 'pt-BR'));
}

// ---------------------------------------------------------------------------
// Filtros de período (dia, semana, mês, período de aulas, ano, faixa)
// ---------------------------------------------------------------------------

/** Datas ISO de início e fim (inclusive) de um período. */
export type Intervalo = { inicio: string; fim: string };

/**
 * Intervalo do filtro em relação a `hoje`:
 * - dia: a última aula que aconteceu até hoje;
 * - semana: domingo a sábado da semana atual;
 * - mês e ano: os atuais, do primeiro ao último dia;
 * - periodo: as datas do período de aulas escolhido (sem nenhum cadastrado, o mês atual);
 * - faixa: a data inicial e final escolhidas (sem elas, o período de aulas).
 */
export function intervaloDoPeriodo(
  periodo: Periodo,
  aulas: (Pick<Aula, 'data'> & Partial<Pick<Aula, 'semAula'>>)[],
  faixa?: Intervalo | null,
  hoje = new Date(),
  periodoAula?: Pick<PeriodoAula, 'inicio' | 'fim'> | null,
): Intervalo {
  const hojeStr = isoDate(hoje);
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  switch (periodo) {
    case 'faixa':
      if (faixa) return faixa;
      return intervaloDoPeriodo('periodo', aulas, null, hoje, periodoAula);
    case 'dia': {
      // Dia sem aula não conta: "dia" = a última aula que aconteceu.
      const ultima = aulas.reduce(
        (maior, a) => (!a.semAula && a.data && a.data <= hojeStr && a.data > maior ? a.data : maior),
        '',
      );
      const dia = ultima || hojeStr;
      return { inicio: dia, fim: dia };
    }
    case 'semana': {
      const domingo = new Date(ano, mes, hoje.getDate() - hoje.getDay());
      const sabado = new Date(ano, mes, domingo.getDate() + 6);
      return { inicio: isoDate(domingo), fim: isoDate(sabado) };
    }
    case 'periodo':
      if (periodoAula) return { inicio: periodoAula.inicio, fim: periodoAula.fim };
      return intervaloDoPeriodo('mes', aulas, null, hoje);
    case 'mes':
      return { inicio: isoDate(new Date(ano, mes, 1)), fim: isoDate(new Date(ano, mes + 1, 0)) };
    case 'ano':
      return { inicio: `${ano}-01-01`, fim: `${ano}-12-31` };
  }
}

/** Texto do intervalo: "aula de 8 de novembro", "8 a 14 de novembro", "novembro de 2026", "1º semestre", "2026". */
export function descricaoDoPeriodo(
  periodo: Periodo,
  { inicio, fim }: Intervalo,
  periodoAula?: Pick<PeriodoAula, 'nome'> | null,
): string {
  switch (periodo) {
    case 'dia':
      return `aula de ${dataPorExtenso(inicio)}`;
    case 'semana':
      return inicio.slice(5, 7) === fim.slice(5, 7)
        ? `${Number(inicio.slice(8, 10))} a ${dataPorExtenso(fim)}`
        : `${dataPorExtenso(inicio)} a ${dataPorExtenso(fim)}`;
    case 'periodo':
      if (periodoAula) return periodoAula.nome;
      return `${MESES[Number(inicio.slice(5, 7)) - 1]} de ${inicio.slice(0, 4)}`;
    case 'mes':
      return `${MESES[Number(inicio.slice(5, 7)) - 1]} de ${inicio.slice(0, 4)}`;
    case 'ano':
      return inicio.slice(0, 4);
    case 'faixa':
      return descricaoDoIntervalo({ inicio, fim });
  }
}

/** "10/11/2026 a 25/11/2026" (ou só a data, se for um dia). */
export const descricaoDoIntervalo = ({ inicio, fim }: Intervalo) =>
  inicio === fim ? dataNumerica(inicio) : `${dataNumerica(inicio)} a ${dataNumerica(fim)}`;

// ---------------------------------------------------------------------------
// Banco ↔ app
// ---------------------------------------------------------------------------

export const periodoDaLinha = (
  l: Pick<PeriodoAulaRow, 'id' | 'nome' | 'data_inicio' | 'data_fim' | 'status' | 'fechado_em'>,
): PeriodoAula => ({
  id: l.id,
  nome: l.nome,
  inicio: l.data_inicio,
  fim: l.data_fim,
  status: l.status,
  fechadoEm: l.fechado_em,
});

export const periodoParaBanco = (d: Pick<DadosPeriodo, 'nome' | 'inicio' | 'fim'>) => ({
  nome: d.nome.trim(),
  data_inicio: d.inicio,
  data_fim: d.fim,
});

export const aulaDaLinha = (
  l: Pick<AulaRow, 'id' | 'periodo_id' | 'numero' | 'data' | 'sem_aula' | 'observacao'>,
): Aula => ({
  id: l.id,
  periodoId: l.periodo_id,
  numero: l.numero,
  data: l.data,
  semAula: l.sem_aula,
  observacao: l.observacao,
});

export const relatorioDaLinha = (l: RelatorioTurmaRow): RelatorioTurma => ({
  id: l.id,
  aulaId: l.aula_id,
  turmaId: l.turma_id,
  matriculados: l.matriculados,
  presentes: l.presentes,
  visitantes: l.visitantes,
  biblias: l.biblias,
  revistas: l.revistas,
  ofertas: Number(l.oferta),
});

type LinhaJson = {
  turma_id: string;
  nome: string;
  ativa: boolean;
  relatorio_id: string | null;
  lancado: boolean;
  matriculados: number;
  presentes: number;
  visitantes: number;
  biblias: number;
  revistas: number;
  oferta: number;
  chamada: { aluno_id: string; nome: string; presente: boolean }[];
};

type RelatorioDaAulaJson = {
  aula: { id: string; numero: number; data: string | null; periodo_id: string; sem_aula: boolean; observacao: string | null };
  periodo: Pick<PeriodoAulaRow, 'id' | 'nome' | 'data_inicio' | 'data_fim' | 'status' | 'fechado_em'>;
  turmas: LinhaJson[];
  totais: Omit<Totais, 'ofertas'> & { oferta: number };
};

/** Resposta de `relatorio_da_aula` / `lancar_aula` / `lancar_sem_aula` / `definir_sem_aula`. */
export function relatorioDaAulaDoJson(json: Json): RelatorioDaAula {
  const r = json as unknown as RelatorioDaAulaJson;
  const aula = aulaDaLinha(r.aula);
  const { oferta, ...totais } = r.totais;
  return {
    aula,
    periodo: periodoDaLinha(r.periodo),
    turmas: r.turmas.map((t) => ({
      turmaId: t.turma_id,
      nome: t.nome,
      ativa: t.ativa,
      lancado: t.lancado,
      matriculados: t.matriculados,
      presentes: t.presentes,
      visitantes: t.visitantes,
      biblias: t.biblias,
      revistas: t.revistas,
      ofertas: Number(t.oferta),
      chamada: t.chamada.map((p) => ({ alunoId: p.aluno_id, nome: p.nome, presente: p.presente })),
    })),
    totais: { ...totais, ofertas: Number(oferta) },
    relatorios: r.turmas
      .filter((t) => t.lancado && t.relatorio_id)
      .map((t) => ({
        id: t.relatorio_id!,
        aulaId: aula.id,
        turmaId: t.turma_id,
        matriculados: t.matriculados,
        presentes: t.presentes,
        visitantes: t.visitantes,
        biblias: t.biblias,
        revistas: t.revistas,
        ofertas: Number(t.oferta),
      })),
  };
}

export const lancamentosParaBanco = (lista: LancamentoParaSalvar[]): Json =>
  lista.map((l) =>
    l.remover
      ? { turma_id: l.turmaId, remover: true }
      : {
          turma_id: l.turmaId,
          presentes: l.presentes,
          visitantes: l.visitantes,
          biblias: l.biblias,
          revistas: l.revistas,
          oferta: l.ofertas,
        },
  );

/** Traduz o erro do banco para a tela de relatórios. */
export function mensagemDoRelatorio(erro: PostgrestError | null, item: 'período' | 'aula' | 'lançamento'): string {
  if (erro?.code === '23505') return 'Já existe uma aula nesta data.';
  // Exclusão do gist: dois períodos com dias em comum.
  if (erro?.code === '23P01') return 'Já existe um período de aulas com dias em comum com essas datas.';
  if (erro?.code === '23503' && item === 'período') {
    return 'O período tem aulas ou gastos: não pode ser excluído (só os vazios).';
  }
  if (erro?.code === '23514' && item === 'período') return 'Confira o nome (2 a 40 letras) e as datas do período.';
  // Regras do banco (período fechado, aula fora do período, datas…): a mensagem já vem pronta.
  if (erro?.code === 'P0001' || erro?.hint === 'periodo_fechado') return erro.message;
  return mensagemDoBanco(erro, item);
}
