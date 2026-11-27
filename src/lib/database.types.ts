// Tipos do banco gerados pelo Supabase (generate_typescript_types).
// Regenerar depois de cada migration nova.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      alunos: {
        Row: {
          ativo: boolean;
          created_at: string;
          data_nascimento: string | null;
          id: string;
          idade: number | null;
          nome: string;
          telefone: string;
          turma_id: string | null;
          updated_at: string;
          usuario_id: string;
        };
        Insert: {
          ativo?: boolean;
          created_at?: string;
          data_nascimento?: string | null;
          id?: string;
          idade?: number | null;
          nome: string;
          telefone?: string;
          turma_id?: string | null;
          updated_at?: string;
          usuario_id?: string;
        };
        Update: {
          ativo?: boolean;
          created_at?: string;
          data_nascimento?: string | null;
          id?: string;
          idade?: number | null;
          nome?: string;
          telefone?: string;
          turma_id?: string | null;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alunos_turma_fk';
            columns: ['turma_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'turmas';
            referencedColumns: ['id', 'usuario_id'];
          },
          {
            foreignKeyName: 'alunos_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      faixas_etarias: {
        Row: {
          ativa: boolean;
          created_at: string;
          id: string;
          idade_maxima: number | null;
          idade_minima: number | null;
          nome: string;
          updated_at: string;
          usuario_id: string;
        };
        Insert: {
          ativa?: boolean;
          created_at?: string;
          id?: string;
          idade_maxima?: number | null;
          idade_minima?: number | null;
          nome: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Update: {
          ativa?: boolean;
          created_at?: string;
          id?: string;
          idade_maxima?: number | null;
          idade_minima?: number | null;
          nome?: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'faixas_etarias_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      aulas: {
        Row: {
          created_at: string;
          /** Data da aula: null = planejada, ainda sem lançamento (a data vem no lançamento). */
          data: string | null;
          id: string;
          /** Número FIXO no período (Aula 01..N, dado na criação). */
          numero: number;
          /** Motivo de não ter havido aula (obrigatório quando `sem_aula`). */
          observacao: string | null;
          /** Não houve aula neste dia (gravado só por `definir_sem_aula`). */
          sem_aula: boolean;
          /** Período de aulas da data (antes `trimestre_id`). */
          periodo_id: string;
          updated_at: string;
          usuario_id: string;
        };
        /** O app só grava `periodo_id` e `data` (grant por coluna); a data chega por `lancar_aula`. */
        Insert: {
          data?: string | null;
          periodo_id: string;
        };
        Update: {
          data?: string | null;
          periodo_id?: string;
        };
        Relationships: [];
      };
      presencas: {
        Row: {
          aluno_id: string;
          presente: boolean;
          relatorio_id: string;
          usuario_id: string;
        };
        Insert: {
          aluno_id: string;
          presente?: boolean;
          relatorio_id: string;
          usuario_id?: string;
        };
        Update: {
          aluno_id?: string;
          presente?: boolean;
          relatorio_id?: string;
          usuario_id?: string;
        };
        Relationships: [];
      };
      relatorios_turma: {
        Row: {
          aula_id: string;
          biblias: number;
          created_at: string;
          id: string;
          matriculados: number;
          oferta: number;
          presentes: number;
          revistas: number;
          turma_id: string;
          updated_at: string;
          usuario_id: string;
          visitantes: number;
        };
        Insert: {
          aula_id: string;
          biblias?: number;
          created_at?: string;
          id?: string;
          matriculados: number;
          oferta?: number;
          presentes?: number;
          revistas?: number;
          turma_id: string;
          updated_at?: string;
          usuario_id?: string;
          visitantes?: number;
        };
        Update: {
          aula_id?: string;
          biblias?: number;
          created_at?: string;
          id?: string;
          matriculados?: number;
          oferta?: number;
          presentes?: number;
          revistas?: number;
          turma_id?: string;
          updated_at?: string;
          usuario_id?: string;
          visitantes?: number;
        };
        Relationships: [];
      };
      /** Períodos de aulas (antes `trimestres`). O app grava só nome, datas e status (grants por coluna). */
      periodos_aula: {
        Row: {
          /** LEGADO do trimestre fixo (só nos períodos migrados); o app não usa. */
          ano: number | null;
          created_at: string;
          data_fim: string;
          data_inicio: string;
          fechado_em: string | null;
          id: string;
          nome: string;
          /** LEGADO do trimestre fixo (só nos períodos migrados); o app não usa. */
          numero: number | null;
          status: 'aberto' | 'fechado';
          updated_at: string;
          usuario_id: string;
        };
        Insert: {
          data_fim: string;
          data_inicio: string;
          nome: string;
        };
        Update: {
          data_fim?: string;
          data_inicio?: string;
          nome?: string;
          status?: 'aberto' | 'fechado';
        };
        Relationships: [];
      };
      tipos_despesa: {
        Row: {
          ativo: boolean;
          created_at: string;
          id: string;
          nome: string;
          updated_at: string;
          usuario_id: string;
        };
        Insert: {
          ativo?: boolean;
          created_at?: string;
          id?: string;
          nome: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Update: {
          ativo?: boolean;
          created_at?: string;
          id?: string;
          nome?: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [];
      };
      despesas: {
        Row: {
          created_at: string;
          data: string;
          descricao: string | null;
          id: string;
          nome: string;
          tipo_despesa_id: string;
          periodo_id: string;
          updated_at: string;
          usuario_id: string;
          valor: number;
        };
        /** `periodo_id` vem da data (gatilho `validar_despesa`); o app não envia. */
        Insert: {
          data: string;
          descricao?: string | null;
          nome: string;
          tipo_despesa_id: string;
          valor: number;
        };
        Update: {
          data?: string;
          descricao?: string | null;
          nome?: string;
          tipo_despesa_id?: string;
          valor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'despesas_tipo_fk';
            columns: ['tipo_despesa_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'tipos_despesa';
            referencedColumns: ['id', 'usuario_id'];
          },
        ];
      };
      transferencias_alunos: {
        Row: {
          aluno_id: string;
          id: string;
          transferido_em: string;
          turma_destino_id: string | null;
          turma_origem_id: string | null;
          usuario_id: string;
        };
        Insert: {
          aluno_id: string;
          id?: string;
          transferido_em?: string;
          turma_destino_id?: string | null;
          turma_origem_id?: string | null;
          usuario_id: string;
        };
        Update: {
          aluno_id?: string;
          id?: string;
          transferido_em?: string;
          turma_destino_id?: string | null;
          turma_origem_id?: string | null;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transferencias_alunos_aluno_fk';
            columns: ['aluno_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'alunos';
            referencedColumns: ['id', 'usuario_id'];
          },
          {
            foreignKeyName: 'transferencias_alunos_destino_fk';
            columns: ['turma_destino_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'turmas';
            referencedColumns: ['id', 'usuario_id'];
          },
          {
            foreignKeyName: 'transferencias_alunos_origem_fk';
            columns: ['turma_origem_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'turmas';
            referencedColumns: ['id', 'usuario_id'];
          },
          {
            foreignKeyName: 'transferencias_alunos_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      turmas: {
        Row: {
          ativa: boolean;
          created_at: string;
          faixa_etaria_id: string;
          id: string;
          nome: string;
          updated_at: string;
          usuario_id: string;
        };
        Insert: {
          ativa?: boolean;
          created_at?: string;
          faixa_etaria_id: string;
          id?: string;
          nome: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Update: {
          ativa?: boolean;
          created_at?: string;
          faixa_etaria_id?: string;
          id?: string;
          nome?: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'turmas_faixa_etaria_fk';
            columns: ['faixa_etaria_id', 'usuario_id'];
            isOneToOne: false;
            referencedRelation: 'faixas_etarias';
            referencedColumns: ['id', 'usuario_id'];
          },
          {
            foreignKeyName: 'turmas_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      usuarios: {
        Row: {
          created_at: string;
          data_nascimento: string;
          email: string;
          id: string;
          nome: string;
          telefone: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          data_nascimento: string;
          email: string;
          id: string;
          nome: string;
          telefone: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          data_nascimento?: string;
          email?: string;
          id?: string;
          nome?: string;
          telefone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      /**
       * GET /financial/balance — `{ periodo_id, inicio, fim, ofertas, despesas, saldo }`.
       * `p_trimestre_id` é o nome LEGADO do parâmetro: recebe o id do PERÍODO de aulas.
       */
      balanco: {
        Args: { p_trimestre_id?: string; p_inicio?: string; p_fim?: string };
        Returns: Json;
      };
      /** Presença da Home — `{ inicio, fim, turmas: [{ turma_id, presentes, matriculados, aulas }] }`. */
      presenca: {
        Args: { p_inicio?: string; p_fim?: string };
        Returns: Json;
      };
      /** Perfil → Alterar senha. Devolve `{ status: 'ok' | 'incorreto' | 'vencido' | 'bloqueado' | 'sem_codigo', restantes? }`. */
      conferir_codigo_senha: {
        Args: { p_codigo: string };
        Returns: Json;
      };
      definir_alunos_da_turma: {
        Args: { p_aluno_ids: string[]; p_turma_id: string };
        Returns: Database['public']['Tables']['alunos']['Row'][];
        SetofOptions: { from: '*'; to: 'alunos'; isOneToOne: false; isSetofReturn: true };
      };
      desvincular_aluno: {
        Args: { p_aluno_id: string };
        Returns: Database['public']['Tables']['alunos']['Row'];
        SetofOptions: { from: '*'; to: 'alunos'; isOneToOne: true; isSetofReturn: false };
      };
      hoje_ebd: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      /** GET /lessons/:id/reports — ver `RelatorioDaAulaJson` em `src/data/relatorio.ts`. */
      relatorio_da_aula: {
        Args: { p_aula_id: string };
        Returns: Json;
      };
      /** PATCH /lessons/:id/no-class — marca (com observação) ou desfaz "não houve aula"; devolve o mesmo que `relatorio_da_aula`. */
      definir_sem_aula: {
        Args: { p_aula_id: string; p_sem_aula: boolean; p_observacao?: string | null };
        Returns: Json;
      };
      /** PUT /lessons/:id/reports — devolve o mesmo que `relatorio_da_aula`. */
      salvar_relatorio_da_aula: {
        Args: { p_aula_id: string; p_lancamentos: Json };
        Returns: Json;
      };
      /** POST /lesson-periods com a quantidade de aulas — `{ periodo, aulas }` (aulas numeradas e sem data). */
      criar_periodo_com_aulas: {
        Args: { p_nome: string; p_data_inicio: string; p_data_fim: string; p_quantidade: number };
        Returns: Json;
      };
      /** Data da aula (obrigatória) + lançamento numa transação — devolve o mesmo que `relatorio_da_aula`. */
      lancar_aula: {
        Args: { p_aula_id: string; p_data: string; p_lancamentos: Json };
        Returns: Json;
      };
      /** Data da aula + "não houve aula" (observação) — devolve o mesmo que `relatorio_da_aula`. */
      lancar_sem_aula: {
        Args: { p_aula_id: string; p_data: string; p_observacao: string };
        Returns: Json;
      };
      transferir_aluno: {
        Args: { p_aluno_id: string; p_nova_turma_id: string };
        Returns: Json;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

type Tabelas = Database['public']['Tables'];

export type UsuarioRow = Tabelas['usuarios']['Row'];
export type FaixaEtariaRow = Tabelas['faixas_etarias']['Row'];
export type TurmaRow = Tabelas['turmas']['Row'];
export type AlunoRow = Tabelas['alunos']['Row'];
export type TransferenciaRow = Tabelas['transferencias_alunos']['Row'];
export type PeriodoAulaRow = Tabelas['periodos_aula']['Row'];
export type AulaRow = Tabelas['aulas']['Row'];
export type RelatorioTurmaRow = Tabelas['relatorios_turma']['Row'];
export type TipoDespesaRow = Tabelas['tipos_despesa']['Row'];
export type DespesaRow = Tabelas['despesas']['Row'];
