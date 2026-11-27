import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Checkbox, IconButton, Text } from 'react-native-paper';

import { Avatar } from '@/components/Avatar';
import { SearchBar } from '@/components/SearchBar';
import { useEscola } from '@/data/EscolaContext';
import type { Aluno } from '@/data/turmas';
import { colors, fonts } from '@/theme';

type AlunoSelectorProps = {
  /** Turma sendo editada (undefined no cadastro de uma turma nova). */
  turmaId?: string;
  selecionados: string[];
  onChange: (ids: string[]) => void;
  /** Edição da turma: mostra "Transferir" ao lado de cada aluno que já está nela. */
  onTransferir?: (aluno: Aluno) => void;
  /** Transferências ainda não salvas: id do aluno → nome da turma de destino. */
  pendentes?: Record<string, string>;
};

/**
 * Lista pesquisável de alunos ATIVOS com caixas de seleção para vincular à turma.
 * Só dá para vincular aluno SEM turma (ou desmarcar quem já é desta turma): quem está em outra
 * turma aparece bloqueado — mudar de turma é pela transferência.
 */
export function AlunoSelector({ turmaId, selecionados, onChange, onTransferir, pendentes = {} }: AlunoSelectorProps) {
  const { alunos, turmas } = useEscola();
  const [busca, setBusca] = useState('');

  const nomeTurma = useMemo(() => new Map(turmas.map((t) => [t.id, t.nome])), [turmas]);
  const emOutraTurma = (turmaDoAluno: string | null) => turmaDoAluno !== null && turmaDoAluno !== turmaId;

  const lista = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    return (
      alunos
        .filter((a) => a.ativo)
        .filter((a) => !termo || a.nome.toLocaleLowerCase('pt-BR').includes(termo))
        // Primeiro quem pode ser marcado; os que estão em outra turma vão para o fim.
        .sort(
          (a, b) =>
            Number(a.turmaId !== null && a.turmaId !== turmaId) - Number(b.turmaId !== null && b.turmaId !== turmaId) ||
            a.nome.localeCompare(b.nome, 'pt-BR'),
        )
    );
  }, [alunos, busca, turmaId]);

  const alternar = (id: string) => {
    onChange(selecionados.includes(id) ? selecionados.filter((s) => s !== id) : [...selecionados, id]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <SearchBar value={busca} onChangeText={setBusca} placeholder="Pesquisar aluno..." />
      </View>
      <Text style={styles.counter}>
        {selecionados.length === 0
          ? 'Nenhum aluno selecionado'
          : `${selecionados.length} aluno${selecionados.length > 1 ? 's' : ''} selecionado${selecionados.length > 1 ? 's' : ''}`}
      </Text>

      {lista.length === 0 ? (
        <Text style={styles.empty}>Nenhum aluno encontrado.</Text>
      ) : (
        lista.map((aluno, index) => {
          const marcado = selecionados.includes(aluno.id);
          const bloqueado = emOutraTurma(aluno.turmaId);
          return (
            <Pressable
              key={aluno.id}
              onPress={() => alternar(aluno.id)}
              disabled={bloqueado}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marcado, disabled: bloqueado }}
              accessibilityLabel={bloqueado ? `${aluno.nome}, já está em outra turma` : aluno.nome}
              style={({ pressed }) => [
                styles.row,
                index > 0 && styles.rowDivider,
                pressed && styles.rowPressed,
              ]}
            >
              <View style={[styles.conteudo, bloqueado && styles.bloqueado]}>
              <Avatar nome={aluno.nome} selected={marcado} />
              <View style={styles.info}>
                <Text style={styles.nome} numberOfLines={1}>
                  {aluno.nome}
                </Text>
                <Text style={styles.detalhe} numberOfLines={1}>
                  {aluno.idade !== null ? `${aluno.idade} anos` : 'Idade não informada'}
                  {bloqueado ? ` · em ${nomeTurma.get(aluno.turmaId ?? '') ?? 'outra turma'}` : ''}
                </Text>
                {bloqueado ? (
                  <Text style={styles.detalhe} numberOfLines={2}>
                    Já está em uma turma: para mudar, use “Transferir aluno”.
                  </Text>
                ) : null}
                {pendentes[aluno.id] ? (
                  <Text style={styles.pendente} numberOfLines={1}>
                    Vai para {pendentes[aluno.id]} ao salvar
                  </Text>
                ) : null}
              </View>
              {onTransferir && turmaId && aluno.turmaId === turmaId ? (
                <IconButton
                  icon="swap-horizontal"
                  size={20}
                  iconColor={colors.primary}
                  containerColor={colors.navActive}
                  onPress={() => onTransferir(aluno)}
                  accessibilityLabel={`Transferir ${aluno.nome}`}
                  style={styles.transferir}
                />
              ) : null}
              <Checkbox.Android
                status={marcado ? 'checked' : 'unchecked'}
                disabled={bloqueado}
                color={colors.primary}
                uncheckedColor={colors.subtext}
                onPress={() => alternar(aluno.id)}
              />
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  searchRow: {
    flexDirection: 'row',
  },
  counter: {
    marginTop: 8,
    marginBottom: 2,
    fontFamily: fonts.interMedium,
    fontSize: 12,
    color: colors.subtext,
  },
  empty: {
    paddingVertical: 24,
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.subtext,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  rowPressed: {
    opacity: 0.7,
  },
  conteudo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bloqueado: {
    opacity: 0.5,
  },
  info: {
    flex: 1,
  },
  transferir: {
    margin: 0,
  },
  pendente: {
    fontFamily: fonts.interMedium,
    fontSize: 12,
    color: colors.primary,
  },
  nome: {
    fontFamily: fonts.interMedium,
    fontSize: 15,
    color: colors.black,
  },
  detalhe: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
});
