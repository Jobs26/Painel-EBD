/**
 * Tipos de apoio das telas (períodos dos filtros, usuário e resumo financeiro).
 * Os dados (cadastros, relatório, gastos) vêm todos do Supabase.
 */

export type ResumoFinanceiro = {
  ofertasTotais: number;
  gastos: number;
};

/**
 * Filtros de período (o padrão é o PERÍODO DE AULAS atual, cadastrado na tela de Relatórios).
 * `periodo` = um período de aulas escolhido; `faixa` = data inicial e final escolhidas.
 */
export type Periodo = 'dia' | 'semana' | 'mes' | 'periodo' | 'ano' | 'faixa';

export const PERIODO_PADRAO: Periodo = 'periodo';

/** Opções fixas do filtro (os períodos de aulas entram um a um, entre "mês" e "ano"). */
export const PERIODOS: { value: Periodo; label: string }[] = [
  { value: 'dia', label: 'Dia (última aula)' },
  { value: 'semana', label: 'Esta semana' },
  { value: 'mes', label: 'Este mês' },
  { value: 'periodo', label: 'Período de aulas' },
  { value: 'ano', label: 'Este ano' },
  { value: 'faixa', label: 'Faixa de datas…' },
];

/** Usuário logado (dados cadastrais exibidos no Perfil). Vem da tabela `usuarios` (useAuth). */
export type Usuario = {
  nome: string;
  email: string;
  /** "(11) 91234-5678" */
  telefone: string;
  /** "DD / MM / AAAA" */
  nascimento: string;
};
