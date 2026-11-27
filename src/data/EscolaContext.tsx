import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth, type Resultado } from '@/data/AuthContext';
import {
  balancoDoJson,
  gastoDaLinha,
  gastoParaBanco,
  mensagemDoGasto,
  ordemDosGastos,
  ordemDosTipos,
  presencaDoJson,
  tipoDaLinha,
  type Balanco,
  type DadosGasto,
  type FiltroGastos,
  type Gasto,
  type LinhaGasto,
  type PresencaDaTurma,
  type TipoDespesa,
} from '@/data/gastos';
import {
  aulaDaLinha,
  lancamentosParaBanco,
  mensagemDoRelatorio,
  ordemDosPeriodos,
  periodoDaLinha,
  periodoParaBanco,
  relatorioDaAulaDoJson,
  relatorioDaLinha,
  type Aula,
  type DadosPeriodo,
  type Intervalo,
  type LancamentoParaSalvar,
  type PeriodoAula,
  type RelatorioDaAula,
  type RelatorioTurma,
  type StatusPeriodo,
} from '@/data/relatorio';
import {
  alunoDaLinha,
  alunoParaBanco,
  faixaDaLinha,
  faixaParaBanco,
  mensagemDoBanco,
  ordemDasFaixas,
  padraoDeBusca,
  transferenciaDaLinha,
  turmaDaLinha,
  turmaParaBanco,
  type Aluno,
  type DadosAluno,
  type DadosFaixaEtaria,
  type DadosTurma,
  type FaixaEtaria,
  type Transferencia,
  type Turma,
} from '@/data/turmas';
import type { AlunoRow, AulaRow, PeriodoAulaRow, TurmaRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type { DadosAluno, DadosTurma, Transferencia } from '@/data/turmas';

/** Tela onde a mensagem curta (Snackbar) deve aparecer. */
export type AreaAviso = 'turmas' | 'alunos' | 'relatorios' | 'gastos' | 'perfil' | 'faixas' | 'tipos';

type EscolaContextValue = {
  // O usuário logado, os dados cadastrais e a troca de senha vêm do `useAuth()` (Supabase).

  // ------------------------------------------------ cadastros (Supabase, ver `src/data/turmas.ts`)
  /** Buscando faixas, turmas e alunos da conta no Supabase. */
  carregandoCadastros: boolean;
  /** Falha ao buscar os cadastros (sem conexão…). `recarregarCadastros` tenta de novo. */
  erroCadastros: string | null;
  recarregarCadastros: () => void;

  /** Todas as faixas da conta (ativas e inativas), na ordem das idades. */
  faixas: FaixaEtaria[];
  turmas: Turma[];
  alunos: Aluno[];

  criarFaixa: (dados: DadosFaixaEtaria) => Promise<Resultado>;
  atualizarFaixa: (id: string, dados: DadosFaixaEtaria) => Promise<Resultado>;
  definirFaixaAtiva: (id: string, ativa: boolean) => Promise<Resultado>;
  /** Exclusão física: o banco recusa se alguma turma usar a faixa. */
  excluirFaixa: (id: string) => Promise<Resultado>;

  criarTurma: (dados: DadosTurma, alunoIds: string[]) => Promise<Resultado>;
  atualizarTurma: (id: string, dados: DadosTurma) => Promise<Resultado>;
  /** Define quais alunos ATIVOS pertencem à turma (vincula e desvincula). */
  definirAlunos: (turmaId: string, alunoIds: string[]) => Promise<Resultado>;
  definirTurmaAtiva: (id: string, ativa: boolean) => Promise<Resultado>;
  /** Busca no servidor as turmas cujo nome contém o termo; devolve as ids (ou `null` se falhar). */
  buscarTurmas: (termo: string) => Promise<string[] | null>;

  /** POST /students: o aluno pode nascer numa turma ATIVA (ou sem turma). */
  criarAluno: (dados: DadosAluno, turmaId: string | null) => Promise<Resultado>;
  /** PUT /students/:id: só dados cadastrais (a turma muda pela transferência). */
  atualizarAluno: (id: string, dados: DadosAluno) => Promise<Resultado>;
  /** PATCH /students/:id/transfer: troca para outra turma ATIVA (também serve para quem está sem turma). */
  transferirAluno: (alunoId: string, novaTurmaId: string) => Promise<Resultado>;
  /** Tira o aluno da turma (fica "sem turma"). */
  removerDaTurma: (alunoId: string) => Promise<Resultado>;
  definirAlunoAtivo: (id: string, ativo: boolean) => Promise<Resultado>;
  /** GET /students?search=&class_id=: ids dos alunos encontrados no servidor (ou `null` se falhar). */
  buscarAlunos: (filtro: { termo: string; turmaId?: string | null }) => Promise<string[] | null>;
  /** Histórico de turmas do aluno, mais recente primeiro (ou `null` se falhar). */
  historicoDoAluno: (alunoId: string) => Promise<Transferencia[] | null>;

  // ------------------------------------------------ relatório (Supabase, ver `src/data/relatorio.ts`)
  /** Buscando períodos de aulas, aulas e lançamentos da conta. */
  carregandoRelatorio: boolean;
  erroRelatorio: string | null;
  /** Períodos de aulas cadastrados, mais recente primeiro (nenhum é criado sozinho). */
  periodos: PeriodoAula[];
  aulas: Aula[];
  /** Lançamentos gravados de todas as aulas (sem a chamada). */
  relatorios: RelatorioTurma[];
  /**
   * POST /lesson-periods (nome + datas, sem dias em comum com outro período) + a QUANTIDADE de
   * aulas: o banco cria as aulas numeradas e sem data (`criar_periodo_com_aulas`).
   */
  criarPeriodo: (dados: DadosPeriodo) => Promise<ResultadoCom<PeriodoAula>>;
  /**
   * PUT /lesson-periods/:id (só aberto; aulas e gastos precisam continuar dentro das datas). A
   * quantidade de aulas a mais cria aulas no fim; a menos exclui as ÚLTIMAS (só vazias).
   */
  atualizarPeriodo: (id: string, dados: DadosPeriodo) => Promise<ResultadoCom<PeriodoAula>>;
  /** PATCH /lesson-periods/:id/status (fechar só depois da data final; reabrir). */
  definirStatusPeriodo: (id: string, status: StatusPeriodo) => Promise<Resultado>;
  /** DELETE /lesson-periods/:id (só aberto e sem aulas nem gastos). */
  excluirPeriodo: (id: string) => Promise<Resultado>;
  /** Só aula sem lançamentos de período aberto (as seguintes sobem uma posição). */
  excluirAula: (id: string) => Promise<Resultado>;
  /** GET /lessons/:id/reports (turmas com a chamada + totais do dia). */
  carregarRelatorioDaAula: (aulaId: string) => Promise<ResultadoCom<RelatorioDaAula>>;
  /** PUT /lessons/:id/reports — grava a DATA da aula (obrigatória) e os lançamentos (`lancar_aula`). */
  salvarRelatorioDaAula: (
    aulaId: string,
    data: string,
    lancamentos: LancamentoParaSalvar[],
  ) => Promise<ResultadoCom<RelatorioDaAula>>;
  /**
   * PATCH /lessons/:id/no-class — `observacao` = motivo: grava a data e marca "não houve aula"
   * (`lancar_sem_aula`); `null` desfaz (a data fica).
   */
  definirSemAula: (aulaId: string, observacao: string | null, data?: string) => Promise<ResultadoCom<RelatorioDaAula>>;

  // ------------------------------------------------ balanço e gastos (Supabase, ver `src/data/gastos.ts`)
  /** Tipos de despesa da conta (ativos e inativos), ativos primeiro. */
  tiposDespesa: TipoDespesa[];
  /** POST /expense-types */
  criarTipoDespesa: (nome: string) => Promise<ResultadoCom<TipoDespesa>>;
  /** PUT /expense-types/:id */
  atualizarTipoDespesa: (id: string, nome: string) => Promise<Resultado>;
  /** PATCH /expense-types/:id/status */
  definirTipoDespesaAtivo: (id: string, ativo: boolean) => Promise<Resultado>;
  /** Exclusão física: o banco recusa se algum gasto usar o tipo. */
  excluirTipoDespesa: (id: string) => Promise<Resultado>;
  /** GET /expenses?lesson_period_id= | ?start_date=&end_date= (mais recentes primeiro). */
  buscarGastos: (filtro: FiltroGastos) => Promise<ResultadoCom<Gasto[]>>;
  /** GET /expenses/:id */
  carregarGasto: (id: string) => Promise<ResultadoCom<Gasto>>;
  /** POST /expenses (o período vem da data; sem período ou período fechado → recusado). */
  criarGasto: (dados: DadosGasto) => Promise<ResultadoCom<Gasto>>;
  /** PUT /expenses/:id */
  atualizarGasto: (id: string, dados: DadosGasto) => Promise<ResultadoCom<Gasto>>;
  /** DELETE /expenses/:id */
  excluirGasto: (id: string) => Promise<Resultado>;
  /** GET /financial/balance: só do período de aulas, ou da faixa de datas. */
  consultarBalanco: (filtro: { periodoId: string } | { intervalo?: Intervalo }) => Promise<ResultadoCom<Balanco>>;
  /** Presença por turma no intervalo (padrão = período de aulas atual). */
  consultarPresenca: (intervalo?: Intervalo) => Promise<ResultadoCom<PresencaDaTurma[]>>;
  /**
   * Muda a cada gravação que mexe em ofertas, gastos ou presença: as consultas ao servidor
   * (balanço, presença, lista de gastos) refazem a busca quando ela muda (`useConsulta`).
   */
  versaoFinanceira: number;

  /** Mensagem exibida na lista da área indicada (ex.: depois de salvar um cadastro). */
  aviso: { area: AreaAviso; mensagem: string; /** Muda a cada aviso: use como `key` do Snackbar. */ id: number } | null;
  avisar: (area: AreaAviso, mensagem: string) => void;
  limparAviso: () => void;
};

const EscolaContext = createContext<EscolaContextValue | null>(null);

type Cadastros = { userId: string; faixas: FaixaEtaria[]; turmas: Turma[]; alunos: Aluno[] };
type DadosRelatorio = {
  userId: string;
  periodos: PeriodoAula[];
  aulas: Aula[];
  relatorios: RelatorioTurma[];
  tiposDespesa: TipoDespesa[];
};

/** Colunas dos gastos com o nome do tipo (GET /expenses). */
const COLUNAS_GASTO = '*, tipos_despesa(nome)';

/** Resultado de uma ação que devolve o registro gravado/lido. */
export type ResultadoCom<T> = { ok: true; dado: T } | { ok: false; erro: string };

const OK: Resultado = { ok: true };
const falha = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });
const ordenarPeriodos = (lista: PeriodoAula[]) => [...lista].sort(ordemDosPeriodos);

/** Colunas que o app usa de `periodos_aula` (ano/numero são legado do trimestre fixo). */
const COLUNAS_PERIODO = 'id, nome, data_inicio, data_fim, status, fechado_em';

/** Troca (ou acrescenta) os itens pela `id`. */
function mesclar<T extends { id: string }>(lista: T[], novos: T[]): T[] {
  const porId = new Map(novos.map((n) => [n.id, n]));
  const mantidos = lista.map((item) => porId.get(item.id) ?? item);
  const ids = new Set(lista.map((item) => item.id));
  return [...mantidos, ...novos.filter((n) => !ids.has(n.id))];
}

/**
 * Faixas etárias, turmas, alunos, o relatório (períodos de aulas, aulas, lançamentos), os tipos de
 * despesa e os gastos vêm do Supabase (só os da conta logada, por RLS).
 */
export function EscolaProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;

  const [cadastros, setCadastros] = useState<Cadastros | null>(null);
  const [erroCadastros, setErroCadastros] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  const [dadosRelatorio, setDadosRelatorio] = useState<DadosRelatorio | null>(null);
  const [erroRelatorio, setErroRelatorio] = useState<string | null>(null);
  const [versaoFinanceira, setVersaoFinanceira] = useState(0);
  const [aviso, setAviso] = useState<EscolaContextValue['aviso']>(null);

  // ---------------------------------------------------------------- carregar do Supabase
  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    Promise.all([
      supabase.from('faixas_etarias').select('*'),
      supabase.from('turmas').select('*').order('nome'),
      supabase.from('alunos').select('*').order('nome'),
    ]).then(([f, t, a]) => {
      if (!ativo) return;
      const erro = f.error ?? t.error ?? a.error;
      if (erro || !f.data || !t.data || !a.data) {
        setErroCadastros(mensagemDoBanco(erro, 'cadastro'));
        return;
      }
      setErroCadastros(null);
      setCadastros({
        userId,
        faixas: f.data.map(faixaDaLinha).sort(ordemDasFaixas),
        turmas: t.data.map(turmaDaLinha),
        alunos: a.data.map(alunoDaLinha),
      });
    });
    return () => {
      ativo = false;
    };
  }, [userId, versao]);

  // Relatório: períodos de aulas, aulas e lançamentos (+ tipos de despesa).
  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    Promise.all([
      supabase.from('periodos_aula').select(COLUNAS_PERIODO),
      supabase.from('aulas').select('*'),
      supabase.from('relatorios_turma').select('*'),
      supabase.from('tipos_despesa').select('id, nome, ativo'),
    ]).then(([p, a, r, d]) => {
      if (!ativo) return;
      const erro = p.error ?? a.error ?? r.error ?? d.error;
      if (erro || !p.data || !a.data || !r.data || !d.data) {
        setErroRelatorio(mensagemDoRelatorio(erro, 'lançamento'));
        return;
      }
      setErroRelatorio(null);
      setDadosRelatorio({
        userId,
        periodos: ordenarPeriodos(p.data.map(periodoDaLinha)),
        aulas: a.data.map(aulaDaLinha),
        relatorios: r.data.map(relatorioDaLinha),
        tiposDespesa: d.data.map(tipoDaLinha).sort(ordemDosTipos),
      });
    });
    return () => {
      ativo = false;
    };
  }, [userId, versao]);

  // Dados de outra conta (ou de antes do logout) nunca aparecem.
  const atuais = cadastros && cadastros.userId === userId ? cadastros : null;
  const faixas = useMemo(() => atuais?.faixas ?? [], [atuais]);
  const turmas = useMemo(() => atuais?.turmas ?? [], [atuais]);
  const alunos = useMemo(() => atuais?.alunos ?? [], [atuais]);
  const carregandoCadastros = !!userId && !atuais && !erroCadastros;

  const relatorioAtual = dadosRelatorio && dadosRelatorio.userId === userId ? dadosRelatorio : null;
  const periodos = useMemo(() => relatorioAtual?.periodos ?? [], [relatorioAtual]);
  const aulas = useMemo(() => relatorioAtual?.aulas ?? [], [relatorioAtual]);
  const relatorios = useMemo(() => relatorioAtual?.relatorios ?? [], [relatorioAtual]);
  const tiposDespesa = useMemo(() => relatorioAtual?.tiposDespesa ?? [], [relatorioAtual]);
  const carregandoRelatorio = !!userId && !relatorioAtual && !erroRelatorio;

  const recarregarCadastros = useCallback(() => {
    setErroCadastros(null);
    setErroRelatorio(null);
    setVersao((v) => v + 1);
    setVersaoFinanceira((v) => v + 1);
  }, []);
  const mudouFinanceiro = useCallback(() => setVersaoFinanceira((v) => v + 1), []);

  /** Aplica no estado as linhas devolvidas pelo banco depois de uma gravação. */
  const atualizarEstado = useCallback(
    (mudanca: { faixas?: FaixaEtaria[]; turmas?: Turma[]; alunos?: Aluno[]; semFaixa?: string }) =>
      setCadastros((atual) => {
        if (!atual) return atual;
        let listaFaixas = mudanca.faixas ? mesclar(atual.faixas, mudanca.faixas) : atual.faixas;
        if (mudanca.semFaixa) listaFaixas = listaFaixas.filter((f) => f.id !== mudanca.semFaixa);
        return {
          ...atual,
          faixas: [...listaFaixas].sort(ordemDasFaixas),
          turmas: mudanca.turmas ? mesclar(atual.turmas, mudanca.turmas) : atual.turmas,
          alunos: mudanca.alunos ? mesclar(atual.alunos, mudanca.alunos) : atual.alunos,
        };
      }),
    [],
  );

  // ---------------------------------------------------------------- faixas etárias
  // POST /age-groups
  const criarFaixa = useCallback(
    async (dados: DadosFaixaEtaria) => {
      const { data, error } = await supabase.from('faixas_etarias').insert(faixaParaBanco(dados)).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'faixa etária'));
      atualizarEstado({ faixas: [faixaDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // PUT /age-groups/:id
  const atualizarFaixa = useCallback(
    async (id: string, dados: DadosFaixaEtaria) => {
      const { data, error } = await supabase
        .from('faixas_etarias')
        .update(faixaParaBanco(dados))
        .eq('id', id)
        .select()
        .single();
      if (error || !data) return falha(mensagemDoBanco(error, 'faixa etária'));
      atualizarEstado({ faixas: [faixaDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // PATCH /age-groups/:id/status
  const definirFaixaAtiva = useCallback(
    async (id: string, ativa: boolean) => {
      const { data, error } = await supabase.from('faixas_etarias').update({ ativa }).eq('id', id).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'faixa etária'));
      atualizarEstado({ faixas: [faixaDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // DELETE /age-groups/:id (bloqueado pela FK se houver turmas)
  const excluirFaixa = useCallback(
    async (id: string) => {
      const { data, error } = await supabase.from('faixas_etarias').delete().eq('id', id).select('id');
      if (error || !data?.length) return falha(mensagemDoBanco(error, 'faixa etária'));
      atualizarEstado({ semFaixa: id });
      return OK;
    },
    [atualizarEstado],
  );

  // ---------------------------------------------------------------- turmas
  // POST /classes/:id/students e DELETE /classes/:id/students/:studentId — numa transação só.
  // Alunos desativados não aparecem na seleção e o banco mantém o vínculo que já tinham.
  const definirAlunos = useCallback(
    async (turmaId: string, alunoIds: string[]) => {
      const naTurma = alunos.filter((a) => a.ativo && a.turmaId === turmaId).map((a) => a.id);
      const mudou = alunoIds.length !== naTurma.length || alunoIds.some((id) => !naTurma.includes(id));
      if (!mudou) return OK;
      const { data, error } = await supabase.rpc('definir_alunos_da_turma', {
        p_turma_id: turmaId,
        p_aluno_ids: alunoIds,
      });
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      atualizarEstado({ alunos: data.map(alunoDaLinha) });
      return OK;
    },
    [alunos, atualizarEstado],
  );

  // POST /classes (+ vínculo opcional dos alunos)
  const criarTurma = useCallback(
    async (dados: DadosTurma, alunoIds: string[]) => {
      const { data, error } = await supabase.from('turmas').insert(turmaParaBanco(dados)).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'turma'));
      const nova = turmaDaLinha(data);
      atualizarEstado({ turmas: [nova] });
      if (alunoIds.length === 0) return OK;
      const vinculo = await definirAlunos(nova.id, alunoIds);
      return vinculo.ok ? OK : falha(`Turma criada, mas os alunos não foram vinculados. ${vinculo.erro}`);
    },
    [atualizarEstado, definirAlunos],
  );

  // PUT /classes/:id
  const atualizarTurma = useCallback(
    async (id: string, dados: DadosTurma) => {
      const { data, error } = await supabase.from('turmas').update(turmaParaBanco(dados)).eq('id', id).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'turma'));
      atualizarEstado({ turmas: [turmaDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // PATCH /classes/:id/status
  const definirTurmaAtiva = useCallback(
    async (id: string, ativa: boolean) => {
      const { data, error } = await supabase.from('turmas').update({ ativa }).eq('id', id).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'turma'));
      atualizarEstado({ turmas: [turmaDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // GET /classes?search=
  const buscarTurmas = useCallback(async (termo: string) => {
    const { data, error } = await supabase.from('turmas').select('id').ilike('nome', padraoDeBusca(termo));
    return error || !data ? null : data.map((t) => t.id);
  }, []);

  // ---------------------------------------------------------------- alunos
  // POST /students
  const criarAluno = useCallback(
    async (dados: DadosAluno, turmaId: string | null) => {
      const { data, error } = await supabase
        .from('alunos')
        .insert({ ...alunoParaBanco(dados), turma_id: turmaId })
        .select()
        .single();
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      atualizarEstado({ alunos: [alunoDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // PUT /students/:id
  const atualizarAluno = useCallback(
    async (id: string, dados: DadosAluno) => {
      const { data, error } = await supabase.from('alunos').update(alunoParaBanco(dados)).eq('id', id).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      atualizarEstado({ alunos: [alunoDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // PATCH /students/:id/transfer — o banco valida aluno, turma de destino ativa e diferente da atual.
  const transferirAluno = useCallback(
    async (alunoId: string, novaTurmaId: string) => {
      const { data, error } = await supabase.rpc('transferir_aluno', {
        p_aluno_id: alunoId,
        p_nova_turma_id: novaTurmaId,
      });
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      const { aluno, turma } = data as { aluno: AlunoRow; turma: TurmaRow };
      atualizarEstado({ alunos: [alunoDaLinha(aluno)], turmas: [turmaDaLinha(turma)] });
      return OK;
    },
    [atualizarEstado],
  );

  const removerDaTurma = useCallback(
    async (alunoId: string) => {
      const { data, error } = await supabase.rpc('desvincular_aluno', { p_aluno_id: alunoId });
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      atualizarEstado({ alunos: [alunoDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // GET /students?search=&class_id=
  const buscarAlunos = useCallback(async ({ termo, turmaId }: { termo: string; turmaId?: string | null }) => {
    let consulta = supabase.from('alunos').select('id').ilike('nome', padraoDeBusca(termo));
    if (turmaId === null) consulta = consulta.is('turma_id', null);
    else if (turmaId) consulta = consulta.eq('turma_id', turmaId);
    const { data, error } = await consulta;
    return error || !data ? null : data.map((a) => a.id);
  }, []);

  const historicoDoAluno = useCallback(async (alunoId: string) => {
    const { data, error } = await supabase
      .from('transferencias_alunos')
      .select('*')
      .eq('aluno_id', alunoId)
      .order('transferido_em', { ascending: false });
    return error || !data ? null : data.map(transferenciaDaLinha);
  }, []);

  // DELETE /students/:id (soft delete)
  const definirAlunoAtivo = useCallback(
    async (id: string, ativo: boolean) => {
      const { data, error } = await supabase.from('alunos').update({ ativo }).eq('id', id).select().single();
      if (error || !data) return falha(mensagemDoBanco(error, 'aluno'));
      atualizarEstado({ alunos: [alunoDaLinha(data)] });
      return OK;
    },
    [atualizarEstado],
  );

  // ---------------------------------------------------------------- relatório
  const alterarRelatorio = useCallback(
    (mudar: (atual: DadosRelatorio) => Partial<Omit<DadosRelatorio, 'userId'>>) =>
      setDadosRelatorio((atual) => (atual ? { ...atual, ...mudar(atual) } : atual)),
    [],
  );

  /** As aulas do período de novo (o banco renumera todas ao criar/excluir uma). */
  const recarregarAulas = useCallback(
    async (periodoId: string) => {
      const { data } = await supabase.from('aulas').select('*').eq('periodo_id', periodoId);
      if (!data) return null;
      const doPeriodo = data.map(aulaDaLinha);
      alterarRelatorio((atual) => ({
        aulas: [...atual.aulas.filter((a) => a.periodoId !== periodoId), ...doPeriodo],
      }));
      return doPeriodo;
    },
    [alterarRelatorio],
  );

  /** Troca (ou acrescenta) o período no estado, mantendo a ordem. */
  const aplicarPeriodo = useCallback(
    (periodo: PeriodoAula) =>
      alterarRelatorio((atual) => ({ periodos: ordenarPeriodos(mesclar(atual.periodos, [periodo])) })),
    [alterarRelatorio],
  );

  // POST /lesson-periods (+ as aulas planejadas, numa transação)
  const criarPeriodo = useCallback(
    async (dados: DadosPeriodo): Promise<ResultadoCom<PeriodoAula>> => {
      const { data, error } = await supabase.rpc('criar_periodo_com_aulas', {
        p_nome: dados.nome.trim(),
        p_data_inicio: dados.inicio,
        p_data_fim: dados.fim,
        p_quantidade: dados.quantidadeAulas,
      });
      if (error || !data) return falha(mensagemDoRelatorio(error, 'período'));
      const resposta = data as unknown as { periodo: PeriodoAulaRow; aulas: AulaRow[] };
      const novo = periodoDaLinha(resposta.periodo);
      const novas = resposta.aulas.map(aulaDaLinha);
      alterarRelatorio((atual) => ({
        periodos: ordenarPeriodos(mesclar(atual.periodos, [novo])),
        aulas: [...atual.aulas.filter((a) => a.periodoId !== novo.id), ...novas],
      }));
      return { ok: true, dado: novo };
    },
    [alterarRelatorio],
  );

  // PUT /lesson-periods/:id (+ a quantidade de aulas)
  const atualizarPeriodo = useCallback(
    async (id: string, dados: DadosPeriodo): Promise<ResultadoCom<PeriodoAula>> => {
      const doPeriodo = aulas.filter((a) => a.periodoId === id).sort((a, b) => a.numero - b.numero);
      const sobrando = doPeriodo.slice(dados.quantidadeAulas);
      // Menos aulas: saem as ÚLTIMAS, só se estiverem vazias (o banco recusa as que têm lançamento).
      if (sobrando.length > 0) {
        const ocupada = sobrando.find((a) => a.data || a.semAula || relatorios.some((r) => r.aulaId === a.id));
        if (ocupada) {
          return falha(
            `A Aula ${String(ocupada.numero).padStart(2, '0')} já tem data ou lançamento: a quantidade não pode ser menor que ${ocupada.numero}.`,
          );
        }
        const { error } = await supabase
          .from('aulas')
          .delete()
          .in(
            'id',
            sobrando.map((a) => a.id),
          );
        if (error) {
          await recarregarAulas(id);
          return falha(mensagemDoRelatorio(error, 'aula'));
        }
      }

      const { data, error } = await supabase
        .from('periodos_aula')
        .update(periodoParaBanco(dados))
        .eq('id', id)
        .select(COLUNAS_PERIODO)
        .single();
      if (error || !data) {
        if (sobrando.length > 0) await recarregarAulas(id);
        return falha(mensagemDoRelatorio(error, 'período'));
      }
      const alterado = periodoDaLinha(data);
      aplicarPeriodo(alterado);

      // Mais aulas: entram no fim (o banco numera e confere o limite de uma por dia).
      const faltando = dados.quantidadeAulas - doPeriodo.length;
      if (faltando > 0) {
        const { error: erroAulas } = await supabase
          .from('aulas')
          .insert(Array.from({ length: faltando }, () => ({ periodo_id: id })));
        if (erroAulas) {
          await recarregarAulas(id);
          return falha(mensagemDoRelatorio(erroAulas, 'aula'));
        }
      }
      if (faltando !== 0) await recarregarAulas(id);
      // As datas mudam o que entra no balanço e na presença filtrados por período.
      mudouFinanceiro();
      return { ok: true, dado: alterado };
    },
    [aulas, relatorios, aplicarPeriodo, mudouFinanceiro, recarregarAulas],
  );

  // PATCH /lesson-periods/:id/status
  const definirStatusPeriodo = useCallback(
    async (id: string, status: StatusPeriodo): Promise<Resultado> => {
      const { data, error } = await supabase
        .from('periodos_aula')
        .update({ status })
        .eq('id', id)
        .select(COLUNAS_PERIODO)
        .single();
      if (error || !data) return falha(mensagemDoRelatorio(error, 'período'));
      aplicarPeriodo(periodoDaLinha(data));
      return OK;
    },
    [aplicarPeriodo],
  );

  // DELETE /lesson-periods/:id
  const excluirPeriodo = useCallback(
    async (id: string): Promise<Resultado> => {
      // As aulas planejadas (vazias) saem junto; com alguma aula lançada o período fica.
      const doPeriodo = aulas.filter((a) => a.periodoId === id);
      if (doPeriodo.some((a) => a.semAula || relatorios.some((r) => r.aulaId === a.id))) {
        return falha('O período tem aulas lançadas: não pode ser excluído (só os períodos sem lançamentos e sem gastos).');
      }
      // Com gastos a FK recusa: confere antes, para não apagar as aulas à toa.
      const { count, error: erroGastos } = await supabase
        .from('despesas')
        .select('id', { count: 'exact', head: true })
        .eq('periodo_id', id);
      if (erroGastos) return falha(mensagemDoRelatorio(erroGastos, 'período'));
      if (count) return falha('O período tem gastos lançados: não pode ser excluído (só os períodos sem lançamentos e sem gastos).');
      if (doPeriodo.length > 0) {
        const { error } = await supabase.from('aulas').delete().eq('periodo_id', id);
        if (error) {
          await recarregarAulas(id);
          return falha(mensagemDoRelatorio(error, 'aula'));
        }
      }
      const { data, error } = await supabase.from('periodos_aula').delete().eq('id', id).select('id');
      if (error || !data?.length) {
        if (doPeriodo.length > 0) await recarregarAulas(id);
        return falha(mensagemDoRelatorio(error, 'período'));
      }
      alterarRelatorio((atual) => ({
        periodos: atual.periodos.filter((p) => p.id !== id),
        aulas: atual.aulas.filter((a) => a.periodoId !== id),
      }));
      return OK;
    },
    [aulas, relatorios, alterarRelatorio, recarregarAulas],
  );

  const excluirAula = useCallback(
    async (id: string): Promise<Resultado> => {
      const aula = aulas.find((a) => a.id === id);
      const { data, error } = await supabase.from('aulas').delete().eq('id', id).select('id');
      if (error || !data?.length) return falha(mensagemDoRelatorio(error, 'aula'));
      if (aula) await recarregarAulas(aula.periodoId);
      return OK;
    },
    [aulas, recarregarAulas],
  );

  /** Aplica no estado o relatório da aula que o banco devolveu (lançamentos e status do período). */
  const aplicarRelatorioDaAula = useCallback(
    (r: RelatorioDaAula) =>
      alterarRelatorio((atual) => ({
        relatorios: [...atual.relatorios.filter((x) => x.aulaId !== r.aula.id), ...r.relatorios],
        periodos: atual.periodos.map((p) => (p.id === r.periodo.id ? r.periodo : p)),
        aulas: atual.aulas.map((a) => (a.id === r.aula.id ? r.aula : a)),
      })),
    [alterarRelatorio],
  );

  // GET /lessons/:id/reports
  const carregarRelatorioDaAula = useCallback(
    async (aulaId: string): Promise<ResultadoCom<RelatorioDaAula>> => {
      const { data, error } = await supabase.rpc('relatorio_da_aula', { p_aula_id: aulaId });
      if (error || !data) return falha(mensagemDoRelatorio(error, 'aula'));
      const relatorio = relatorioDaAulaDoJson(data);
      aplicarRelatorioDaAula(relatorio);
      return { ok: true, dado: relatorio };
    },
    [aplicarRelatorioDaAula],
  );

  // PUT /lessons/:id/reports
  const salvarRelatorioDaAula = useCallback(
    async (aulaId: string, dataDaAula: string, lancamentos: LancamentoParaSalvar[]): Promise<ResultadoCom<RelatorioDaAula>> => {
      const { data, error } = await supabase.rpc('lancar_aula', {
        p_aula_id: aulaId,
        p_data: dataDaAula,
        p_lancamentos: lancamentosParaBanco(lancamentos),
      });
      if (error || !data) return falha(mensagemDoRelatorio(error, 'lançamento'));
      const relatorio = relatorioDaAulaDoJson(data);
      aplicarRelatorioDaAula(relatorio);
      mudouFinanceiro();
      return { ok: true, dado: relatorio };
    },
    [aplicarRelatorioDaAula, mudouFinanceiro],
  );

  // PATCH /lessons/:id/no-class
  const definirSemAula = useCallback(
    async (aulaId: string, observacao: string | null, dataDaAula?: string): Promise<ResultadoCom<RelatorioDaAula>> => {
      const { data, error } =
        observacao !== null && dataDaAula
          ? await supabase.rpc('lancar_sem_aula', {
              p_aula_id: aulaId,
              p_data: dataDaAula,
              p_observacao: observacao.trim(),
            })
          : await supabase.rpc('definir_sem_aula', {
              p_aula_id: aulaId,
              p_sem_aula: observacao !== null,
              p_observacao: observacao?.trim() ?? null,
            });
      if (error || !data) return falha(mensagemDoRelatorio(error, 'aula'));
      const relatorio = relatorioDaAulaDoJson(data);
      aplicarRelatorioDaAula(relatorio);
      mudouFinanceiro();
      return { ok: true, dado: relatorio };
    },
    [aplicarRelatorioDaAula, mudouFinanceiro],
  );

  // ---------------------------------------------------------------- tipos de despesa
  const aplicarTipo = useCallback(
    (tipo: TipoDespesa) =>
      alterarRelatorio((atual) => ({ tiposDespesa: mesclar(atual.tiposDespesa, [tipo]).sort(ordemDosTipos) })),
    [alterarRelatorio],
  );

  // POST /expense-types
  const criarTipoDespesa = useCallback(
    async (nome: string): Promise<ResultadoCom<TipoDespesa>> => {
      const { data, error } = await supabase
        .from('tipos_despesa')
        .insert({ nome: nome.trim() })
        .select('id, nome, ativo')
        .single();
      if (error || !data) return falha(mensagemDoGasto(error, 'tipo de despesa'));
      const tipo = tipoDaLinha(data);
      aplicarTipo(tipo);
      return { ok: true, dado: tipo };
    },
    [aplicarTipo],
  );

  // PUT /expense-types/:id e PATCH /expense-types/:id/status
  const alterarTipoDespesa = useCallback(
    async (id: string, mudanca: { nome?: string; ativo?: boolean }): Promise<Resultado> => {
      const { data, error } = await supabase
        .from('tipos_despesa')
        .update(mudanca)
        .eq('id', id)
        .select('id, nome, ativo')
        .single();
      if (error || !data) return falha(mensagemDoGasto(error, 'tipo de despesa'));
      aplicarTipo(tipoDaLinha(data));
      // O nome do tipo aparece na lista de gastos.
      mudouFinanceiro();
      return OK;
    },
    [aplicarTipo, mudouFinanceiro],
  );
  const atualizarTipoDespesa = useCallback(
    (id: string, nome: string) => alterarTipoDespesa(id, { nome: nome.trim() }),
    [alterarTipoDespesa],
  );
  const definirTipoDespesaAtivo = useCallback(
    (id: string, ativo: boolean) => alterarTipoDespesa(id, { ativo }),
    [alterarTipoDespesa],
  );

  const excluirTipoDespesa = useCallback(
    async (id: string): Promise<Resultado> => {
      const { data, error } = await supabase.from('tipos_despesa').delete().eq('id', id).select('id');
      if (error || !data?.length) return falha(mensagemDoGasto(error, 'tipo de despesa'));
      alterarRelatorio((atual) => ({ tiposDespesa: atual.tiposDespesa.filter((t) => t.id !== id) }));
      return OK;
    },
    [alterarRelatorio],
  );

  // ---------------------------------------------------------------- gastos
  // GET /expenses?lesson_period_id= | ?start_date=&end_date=
  const buscarGastos = useCallback(async (filtro: FiltroGastos): Promise<ResultadoCom<Gasto[]>> => {
    let consulta = supabase.from('despesas').select(COLUNAS_GASTO);
    consulta =
      'periodoId' in filtro
        ? consulta.eq('periodo_id', filtro.periodoId)
        : consulta.gte('data', filtro.intervalo.inicio).lte('data', filtro.intervalo.fim);
    const { data, error } = await consulta.order('data', { ascending: false });
    if (error || !data) return falha(mensagemDoGasto(error, 'gasto'));
    return { ok: true, dado: (data as LinhaGasto[]).map(gastoDaLinha).sort(ordemDosGastos) };
  }, []);

  const carregarGasto = useCallback(async (id: string): Promise<ResultadoCom<Gasto>> => {
    const { data, error } = await supabase.from('despesas').select(COLUNAS_GASTO).eq('id', id).maybeSingle();
    if (error) return falha(mensagemDoGasto(error, 'gasto'));
    if (!data) return falha('Gasto não encontrado.');
    return { ok: true, dado: gastoDaLinha(data as LinhaGasto) };
  }, []);

  // POST /expenses (o banco liga ao período de aulas da data; nada é criado sozinho)
  const criarGasto = useCallback(
    async (dados: DadosGasto): Promise<ResultadoCom<Gasto>> => {
      const { data, error } = await supabase.from('despesas').insert(gastoParaBanco(dados)).select(COLUNAS_GASTO).single();
      if (error || !data) return falha(mensagemDoGasto(error, 'gasto'));
      mudouFinanceiro();
      return { ok: true, dado: gastoDaLinha(data as LinhaGasto) };
    },
    [mudouFinanceiro],
  );

  // PUT /expenses/:id
  const atualizarGasto = useCallback(
    async (id: string, dados: DadosGasto): Promise<ResultadoCom<Gasto>> => {
      const { data, error } = await supabase
        .from('despesas')
        .update(gastoParaBanco(dados))
        .eq('id', id)
        .select(COLUNAS_GASTO)
        .single();
      if (error || !data) return falha(mensagemDoGasto(error, 'gasto'));
      mudouFinanceiro();
      return { ok: true, dado: gastoDaLinha(data as LinhaGasto) };
    },
    [mudouFinanceiro],
  );

  // DELETE /expenses/:id
  const excluirGasto = useCallback(
    async (id: string): Promise<Resultado> => {
      const { data, error } = await supabase.from('despesas').delete().eq('id', id).select('id');
      if (error || !data?.length) return falha(mensagemDoGasto(error, 'gasto'));
      mudouFinanceiro();
      return OK;
    },
    [mudouFinanceiro],
  );

  // GET /financial/balance
  const consultarBalanco = useCallback(
    async (filtro: { periodoId: string } | { intervalo?: Intervalo }): Promise<ResultadoCom<Balanco>> => {
      // `p_trimestre_id` é o nome legado do parâmetro no banco: recebe o id do período de aulas.
      const args =
        'periodoId' in filtro
          ? { p_trimestre_id: filtro.periodoId }
          : filtro.intervalo
            ? { p_inicio: filtro.intervalo.inicio, p_fim: filtro.intervalo.fim }
            : {};
      const { data, error } = await supabase.rpc('balanco', args);
      if (error || !data) return falha(mensagemDoGasto(error, 'balanço'));
      return { ok: true, dado: balancoDoJson(data) };
    },
    [],
  );

  const consultarPresenca = useCallback(async (intervalo?: Intervalo): Promise<ResultadoCom<PresencaDaTurma[]>> => {
    const { data, error } = await supabase.rpc(
      'presenca',
      intervalo ? { p_inicio: intervalo.inicio, p_fim: intervalo.fim } : {},
    );
    if (error || !data) return falha(mensagemDoGasto(error, 'balanço'));
    return { ok: true, dado: presencaDoJson(data) };
  }, []);

  // `id` novo a cada aviso: o Snackbar (com key={aviso.id}) reinicia a contagem e um
  // aviso logo depois de outro não é apagado pelo tempo do anterior.
  const avisar = useCallback(
    (area: AreaAviso, mensagem: string) => setAviso((atual) => ({ area, mensagem, id: (atual?.id ?? 0) + 1 })),
    [],
  );
  const limparAviso = useCallback(() => setAviso(null), []);

  const value = useMemo<EscolaContextValue>(
    () => ({
      carregandoCadastros,
      erroCadastros,
      recarregarCadastros,
      faixas,
      turmas,
      alunos,
      criarFaixa,
      atualizarFaixa,
      definirFaixaAtiva,
      excluirFaixa,
      criarTurma,
      atualizarTurma,
      definirAlunos,
      definirTurmaAtiva,
      buscarTurmas,
      criarAluno,
      atualizarAluno,
      transferirAluno,
      removerDaTurma,
      definirAlunoAtivo,
      buscarAlunos,
      historicoDoAluno,
      carregandoRelatorio,
      erroRelatorio,
      periodos,
      aulas,
      relatorios,
      criarPeriodo,
      atualizarPeriodo,
      definirStatusPeriodo,
      excluirPeriodo,
      excluirAula,
      carregarRelatorioDaAula,
      salvarRelatorioDaAula,
      definirSemAula,
      tiposDespesa,
      criarTipoDespesa,
      atualizarTipoDespesa,
      definirTipoDespesaAtivo,
      excluirTipoDespesa,
      buscarGastos,
      carregarGasto,
      criarGasto,
      atualizarGasto,
      excluirGasto,
      consultarBalanco,
      consultarPresenca,
      versaoFinanceira,
      aviso,
      avisar,
      limparAviso,
    }),
    [
      carregandoCadastros,
      erroCadastros,
      recarregarCadastros,
      faixas,
      turmas,
      alunos,
      criarFaixa,
      atualizarFaixa,
      definirFaixaAtiva,
      excluirFaixa,
      criarTurma,
      atualizarTurma,
      definirAlunos,
      definirTurmaAtiva,
      buscarTurmas,
      criarAluno,
      atualizarAluno,
      transferirAluno,
      removerDaTurma,
      definirAlunoAtivo,
      buscarAlunos,
      historicoDoAluno,
      carregandoRelatorio,
      erroRelatorio,
      periodos,
      aulas,
      relatorios,
      criarPeriodo,
      atualizarPeriodo,
      definirStatusPeriodo,
      excluirPeriodo,
      excluirAula,
      carregarRelatorioDaAula,
      salvarRelatorioDaAula,
      definirSemAula,
      tiposDespesa,
      criarTipoDespesa,
      atualizarTipoDespesa,
      definirTipoDespesaAtivo,
      excluirTipoDespesa,
      buscarGastos,
      carregarGasto,
      criarGasto,
      atualizarGasto,
      excluirGasto,
      consultarBalanco,
      consultarPresenca,
      versaoFinanceira,
      aviso,
      avisar,
      limparAviso,
    ],
  );

  return <EscolaContext.Provider value={value}>{children}</EscolaContext.Provider>;
}

export function useEscola() {
  const ctx = useContext(EscolaContext);
  if (!ctx) throw new Error('useEscola precisa estar dentro de <EscolaProvider>.');
  return ctx;
}
