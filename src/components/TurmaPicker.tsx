import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { RadioButton, Text } from 'react-native-paper';

import PeopleGroupIcon from '@assets/icons/people-group-sm.svg';
import { useEscola } from '@/data/EscolaContext';
import { descricaoIdade, faixaDaIdade } from '@/data/turmas';
import { colors, fonts } from '@/theme';

type TurmaPickerProps = {
  value: string | null;
  onChange: (turmaId: string | null) => void;
  /** Idade do aluno: destaca a turma da faixa etária correspondente. */
  idade: number | null;
  /** Mostra a opção "Sem turma" (cadastro). Na transferência fica de fora. */
  semTurma?: boolean;
  /** Turma atual do aluno (transferência): aparece desabilitada, com o selo "Turma atual". */
  turmaAtual?: string | null;
};

const SEM_TURMA = 'sem-turma';

/** Lista de opções (seleção única) com as turmas ATIVAS para vincular ou transferir o aluno. */
export function TurmaPicker({ value, onChange, idade, semTurma = true, turmaAtual = null }: TurmaPickerProps) {
  const { turmas, alunos, faixas } = useEscola();
  const faixaRecomendada = idade !== null ? faixaDaIdade(idade, faixas) : null;
  const faixaPorId = useMemo(() => new Map(faixas.map((f) => [f.id, f])), [faixas]);

  const opcoes = useMemo(
    () =>
      turmas
        .filter((t) => t.ativa)
        .sort((a, b) => {
          // A turma atual fica no topo; depois a recomendada pela idade; depois por nome.
          const atual = Number(b.id === turmaAtual) - Number(a.id === turmaAtual);
          const ra = Number(a.faixaEtariaId === faixaRecomendada);
          const rb = Number(b.faixaEtariaId === faixaRecomendada);
          return atual || rb - ra || a.nome.localeCompare(b.nome, 'pt-BR');
        }),
    [turmas, turmaAtual, faixaRecomendada],
  );
  const selecionaveis = opcoes.filter((t) => t.id !== turmaAtual).length;

  const totalAlunos = (turmaId: string) => alunos.filter((a) => a.ativo && a.turmaId === turmaId).length;

  return (
    <RadioButton.Group value={value ?? SEM_TURMA} onValueChange={(v) => onChange(v === SEM_TURMA ? null : v)}>
      {semTurma ? (
        <Opcao
          valor={SEM_TURMA}
          selecionado={value === null}
          titulo="Sem turma"
          detalhe="Vincular depois"
          onPress={() => onChange(null)}
        />
      ) : null}
      {opcoes.map((turma) => {
        const faixa = faixaPorId.get(turma.faixaEtariaId);
        const idadeFaixa = faixa ? descricaoIdade(faixa) : '';
        const n = totalAlunos(turma.id);
        const atual = turma.id === turmaAtual;
        return (
          <Opcao
            key={turma.id}
            valor={turma.id}
            selecionado={value === turma.id}
            titulo={turma.nome}
            detalhe={`${faixa?.nome ?? 'Sem faixa'}${idadeFaixa ? ` (${idadeFaixa})` : ''} · ${n} aluno${n === 1 ? '' : 's'}`}
            selo={atual ? 'Turma atual' : turma.faixaEtariaId === faixaRecomendada ? 'Recomendada' : undefined}
            desabilitada={atual}
            icone
            onPress={() => onChange(turma.id)}
          />
        );
      })}
      {selecionaveis === 0 ? (
        <Text style={styles.empty}>
          {semTurma
            ? 'Nenhuma turma ativa. Cadastre uma na tela de Turmas.'
            : 'Nenhuma outra turma ativa. Cadastre ou reative uma na tela de Turmas.'}
        </Text>
      ) : null}
    </RadioButton.Group>
  );
}

type OpcaoProps = {
  valor: string;
  selecionado: boolean;
  titulo: string;
  detalhe: string;
  /** "Recomendada" (verde) ou "Turma atual" (cinza, com a opção desabilitada). */
  selo?: string;
  desabilitada?: boolean;
  icone?: boolean;
  onPress: () => void;
};

function Opcao({ valor, selecionado, titulo, detalhe, selo, desabilitada = false, icone = false, onPress }: OpcaoProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desabilitada}
      accessibilityRole="radio"
      accessibilityState={{ checked: selecionado, disabled: desabilitada }}
      accessibilityLabel={`${titulo}${selo ? `, ${selo.toLocaleLowerCase('pt-BR')}` : ''}`}
      style={({ pressed }) => [
        styles.row,
        selecionado && styles.rowSelected,
        desabilitada && styles.rowDisabled,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.icon}>{icone ? <PeopleGroupIcon /> : null}</View>
      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text style={styles.titulo} numberOfLines={1}>
            {titulo}
          </Text>
          {selo ? (
            <View style={[styles.badge, desabilitada && styles.badgeAtual]}>
              <Text style={styles.badgeText}>{selo}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.detalhe} numberOfLines={1}>
          {detalhe}
        </Text>
      </View>
      <RadioButton.Android
        value={valor}
        disabled={desabilitada}
        color={colors.primary}
        uncheckedColor={colors.subtext}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 2,
    marginBottom: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.navActive,
  },
  rowDisabled: {
    backgroundColor: colors.fieldDisabled,
    borderColor: colors.fieldBorder,
  },
  pressed: {
    opacity: 0.75,
  },
  icon: {
    width: 24,
    alignItems: 'center',
  },
  info: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titulo: {
    flexShrink: 1,
    fontFamily: fonts.interMedium,
    fontSize: 15,
    color: colors.black,
  },
  detalhe: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: colors.presence,
  },
  badgeAtual: {
    backgroundColor: colors.subtext,
  },
  badgeText: {
    fontFamily: fonts.interSemiBold,
    fontSize: 10,
    color: colors.white,
  },
  empty: {
    paddingVertical: 12,
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
});
