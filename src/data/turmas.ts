/**
 * REGRA — faixas etárias, turmas (classes) e alunos (Supabase)
 *
 * Banco: `faixas_etarias`, `turmas` e `alunos`
 * (migration `supabase/migrations/20261120133320_criar_faixas_turmas_alunos.sql`).
 * Cada conta só vê e altera os próprios cadastros (RLS por `usuario_id`). As "rotas" dos
 * cards do Trello são as chamadas do supabase-js (PostgREST), sem servidor próprio:
 *
 * Faixas etárias (gerenciadas no Perfil → Faixas etárias)
 * - Nome obrigatório (2 a 40 letras) e sem repetir na conta (maiúsculas/espaços não contam).
 * - Idade mínima e máxima opcionais (0 a 120, mínima ≤ máxima). Servem para recomendar a
 *   turma do aluno pela idade.
 * - Toda conta nova começa com as 5 faixas padrão (Crianças, Adolescentes, Jovens, Adultos,
 *   Melhor idade), criadas por gatilho.
 * - Desativar: some do cadastro de turmas (turmas que já usam continuam com ela).
 *   Excluir: só se nenhuma turma usar a faixa (a FK do banco bloqueia).
 *
 * Turmas
 * - Nome obrigatório (até 40) e sem repetir na conta; faixa etária obrigatória.
 * - O banco confere se a faixa existe, é da mesma conta e está ativa (FK composta + gatilho).
 * - Busca por parte do nome no servidor (`ilike`, índice trigram).
 * - Desativar = soft delete (`ativa = false`): a turma some da Home, dos Relatórios (período
 *   de aulas aberto) e da escolha de turma do aluno, mas continua na tela de turmas para reativar.
 *
 * Alunos (migration `..._transferencia_de_alunos`)
 * - Um aluno pertence a no máximo uma turma (`alunos.turma_id`, relação 1:N): estruturalmente
 *   não dá para ficar em duas turmas ao mesmo tempo.
 * - POST /students → `insert` em `alunos`: nome obrigatório (até 80), nascimento válido (não
 *   futuro), telefone vazio ou com 10–11 dígitos; turma opcional, mas se vier precisa existir,
 *   ser da conta e estar ativa (FK composta + gatilho). O app só oferece turmas ativas.
 * - GET /students → `select` (+ busca no servidor por parte do nome e filtro por turma,
 *   `buscarAlunos`); a turma atual vem da lista de turmas já carregada.
 * - PUT /students/:id → `update` só de nome, idade, telefone e nascimento. A troca de turma é
 *   restrita ao fluxo de transferência: o app NÃO tem permissão de UPDATE em `turma_id`.
 * - PATCH /students/:id/transfer → `rpc('transferir_aluno', { p_aluno_id, p_nova_turma_id })`:
 *   o banco valida aluno existente e ativo, turma de destino existente, ativa e diferente da
 *   atual, troca a turma e devolve `{ aluno, turma }`.
 * - VINCULAR só aluno SEM turma: marcar/desmarcar alunos na turma → `rpc('definir_alunos_da_turma')`
 *   (numa transação) recusa aluno que já está em outra turma; para mudar de turma, só pela
 *   transferência. "Tirar da turma" → `rpc('desvincular_aluno')`.
 * - Toda mudança de turma (cadastro com turma, transferência, saída) fica no histórico
 *   `transferencias_alunos`, gravado por gatilho (o app só lê).
 * - Quem já estava numa turma desativada continua nela até ser transferido.
 * - DELETE /students/:id → soft delete (`ativo = false`); aluno desativado não é transferido.
 */
import type { PostgrestError } from '@supabase/supabase-js';

import { nascimentoDoBanco, nascimentoParaBanco } from '@/data/auth';
import type { AlunoRow, FaixaEtariaRow, TransferenciaRow, TurmaRow } from '@/lib/database.types';

export type FaixaEtaria = {
  id: string;
  nome: string;
  idadeMinima: number | null;
  idadeMaxima: number | null;
  /** `false` = faixa desativada (não aparece no cadastro de turmas). */
  ativa: boolean;
};

export type Turma = {
  id: string;
  nome: string;
  faixaEtariaId: string;
  /** `false` = turma desativada (soft delete). */
  ativa: boolean;
};

export type Aluno = {
  id: string;
  nome: string;
  /** `null` quando a idade ainda não foi informada. */
  idade: number | null;
  /** Telefone já formatado, ex.: "(11) 91234-5678" ('' se não informado). */
  telefone: string;
  /** Data de nascimento "DD / MM / AAAA" ('' se não informada). */
  nascimento: string;
  /** Turma à qual o aluno está vinculado (um aluno pertence a no máximo uma turma). */
  turmaId: string | null;
  /** `false` = aluno desativado (soft delete). */
  ativo: boolean;
};

export type DadosFaixaEtaria = Pick<FaixaEtaria, 'nome' | 'idadeMinima' | 'idadeMaxima'>;
export type DadosTurma = Pick<Turma, 'nome' | 'faixaEtariaId'>;
/** Dados cadastrais do aluno (a turma é tratada à parte: cadastro ou transferência). */
export type DadosAluno = Pick<Aluno, 'nome' | 'idade' | 'telefone' | 'nascimento'>;

/** Uma linha do histórico de turmas do aluno (`null` = sem turma). */
export type Transferencia = {
  id: string;
  origemId: string | null;
  destinoId: string | null;
  /** ISO 8601 */
  em: string;
};

export const IDADE_MAXIMA = 120;
export const NOME_FAIXA_MAX = 40;
export const NOME_TURMA_MAX = 40;

/** Compara nomes como o banco (sem diferenciar maiúsculas e espaços nas pontas). */
export const mesmoNome = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');

/** "3 a 11 anos", "60 anos ou mais", "até 2 anos" ou '' (sem idades). */
export function descricaoIdade({ idadeMinima: min, idadeMaxima: max }: Pick<FaixaEtaria, 'idadeMinima' | 'idadeMaxima'>) {
  if (min !== null && max !== null) return min === max ? `${min} anos` : `${min} a ${max} anos`;
  if (min !== null) return `${min} anos ou mais`;
  if (max !== null) return `até ${max} anos`;
  return '';
}

/** Faixa ativa que cobre a idade (para recomendar a turma do aluno); `null` se nenhuma. */
export function faixaDaIdade(idade: number, faixas: FaixaEtaria[]): string | null {
  const faixa = faixas.find(
    (f) =>
      f.ativa &&
      (f.idadeMinima !== null || f.idadeMaxima !== null) &&
      idade >= (f.idadeMinima ?? 0) &&
      idade <= (f.idadeMaxima ?? IDADE_MAXIMA),
  );
  return faixa?.id ?? null;
}

/** Ordem das faixas nas telas: pela idade mínima, depois pelo nome. */
export const ordemDasFaixas = (a: FaixaEtaria, b: FaixaEtaria) =>
  (a.idadeMinima ?? a.idadeMaxima ?? IDADE_MAXIMA + 1) - (b.idadeMinima ?? b.idadeMaxima ?? IDADE_MAXIMA + 1) ||
  a.nome.localeCompare(b.nome, 'pt-BR');

/** Escapa `%`, `_` e `\` para usar o texto digitado num `ilike`. */
export const padraoDeBusca = (termo: string) => `%${termo.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------------------------------------------------------------- banco ↔ app

export const faixaDaLinha = (l: FaixaEtariaRow): FaixaEtaria => ({
  id: l.id,
  nome: l.nome,
  idadeMinima: l.idade_minima,
  idadeMaxima: l.idade_maxima,
  ativa: l.ativa,
});

export const turmaDaLinha = (l: TurmaRow): Turma => ({
  id: l.id,
  nome: l.nome,
  faixaEtariaId: l.faixa_etaria_id,
  ativa: l.ativa,
});

export const alunoDaLinha = (l: AlunoRow): Aluno => ({
  id: l.id,
  nome: l.nome,
  idade: l.idade,
  telefone: l.telefone,
  nascimento: l.data_nascimento ? nascimentoDoBanco(l.data_nascimento) : '',
  turmaId: l.turma_id,
  ativo: l.ativo,
});

export const faixaParaBanco = (d: DadosFaixaEtaria) => ({
  nome: d.nome.trim(),
  idade_minima: d.idadeMinima,
  idade_maxima: d.idadeMaxima,
});

export const turmaParaBanco = (d: DadosTurma) => ({ nome: d.nome.trim(), faixa_etaria_id: d.faixaEtariaId });

/** Campos que o PUT pode alterar (sem `turma_id`: troca de turma só pela transferência). */
export const alunoParaBanco = (d: DadosAluno) => ({
  nome: d.nome.trim(),
  idade: d.idade,
  telefone: d.telefone,
  data_nascimento: d.nascimento ? nascimentoParaBanco(d.nascimento) : null,
});

export const transferenciaDaLinha = (l: TransferenciaRow): Transferencia => ({
  id: l.id,
  origemId: l.turma_origem_id,
  destinoId: l.turma_destino_id,
  em: l.transferido_em,
});

/** Traduz o erro do banco para a mensagem da tela (`item`: "turma", "faixa etária"…). */
export function mensagemDoBanco(erro: PostgrestError | null, item: string): string {
  switch (erro?.code) {
    case '23505':
      return `Já existe ${item === 'turma' || item === 'faixa etária' ? 'uma' : 'um'} ${item} com esse nome.`;
    case '23503':
      return erro.message.includes('turmas_faixa_etaria_fk')
        ? 'Há turmas usando esta faixa etária: desative em vez de excluir.'
        : 'Registro vinculado não encontrado. Atualize a tela e tente de novo.';
    case '23514':
      return 'Dados inválidos. Confira os campos e tente de novo.';
    case 'P0001':
      // Mensagens dos gatilhos e das funções de transferência.
      return erro.hint === 'mesma_turma' || erro.hint === 'aluno_inativo' || erro.hint === 'aluno_em_outra_turma'
        ? erro.message
        : `${erro.message} Atualize a tela e escolha outra opção.`;
    case '42501':
      return 'Sem permissão para esta ação.';
  }
  if (!erro || erro.message.includes('Failed to fetch') || erro.message.includes('Network request failed')) {
    return 'Sem conexão com o servidor. Verifique a internet e tente novamente.';
  }
  return 'Não foi possível salvar. Tente novamente.';
}
