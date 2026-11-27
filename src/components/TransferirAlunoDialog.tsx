import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { TurmaPicker } from '@/components/TurmaPicker';
import { useEscola } from '@/data/EscolaContext';
import type { Aluno } from '@/data/turmas';
import { colors, fonts } from '@/theme';

type TransferirAlunoDialogProps = {
  aluno: Aluno | null;
  onDismiss: () => void;
  /**
   * Modo imediato (lista de alunos, sem botão "Salvar"): grava no banco ao confirmar e chama
   * com a mensagem de sucesso.
   */
  onConcluido?: (mensagem: string) => void;
  /**
   * Modo "só confirmar" (telas de edição): NÃO grava nada; devolve a turma escolhida
   * (`null` = tirar da turma) e quem grava é o "Salvar alterações" da tela.
   */
  onEscolher?: (destino: string | null) => void;
  /** Destino já escolhido antes (transferência pendente), para reabrir com ele marcado. */
  destinoInicial?: string | null;
  /** Mostra "Tirar da turma". Padrão: sim. */
  permitirTirar?: boolean;
};

/**
 * Pop-up "Transferir aluno" (PATCH /students/:id/transfer): lista só as turmas ATIVAS, com a
 * turma atual desabilitada; "Confirmar" só libera depois de escolher a turma de destino.
 * Aluno sem turma usa o mesmo fluxo para entrar numa turma.
 */
export function TransferirAlunoDialog({ aluno, onDismiss, ...props }: TransferirAlunoDialogProps) {
  return (
    <Portal>
      <Dialog visible={!!aluno} onDismiss={onDismiss} style={styles.dialog}>
        {/* `key` recria o conteúdo a cada aluno aberto, reiniciando a escolha. */}
        {aluno ? <Conteudo key={aluno.id} aluno={aluno} onDismiss={onDismiss} {...props} /> : null}
      </Dialog>
    </Portal>
  );
}

function Conteudo({
  aluno,
  onDismiss,
  onConcluido,
  onEscolher,
  destinoInicial = null,
  permitirTirar = true,
}: TransferirAlunoDialogProps & { aluno: Aluno }) {
  const { turmas, transferirAluno, removerDaTurma } = useEscola();
  const [destino, setDestino] = useState<string | null>(destinoInicial);
  const [salvando, setSalvando] = useState<'transferir' | 'remover' | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const atual = aluno.turmaId ? turmas.find((t) => t.id === aluno.turmaId) : undefined;
  const transferencia = !!aluno.turmaId;
  const soConfirmar = !!onEscolher;

  const confirmar = async () => {
    if (!destino || salvando) return;
    if (onEscolher) return onEscolher(destino);
    setSalvando('transferir');
    setErro(null);
    const resultado = await transferirAluno(aluno.id, destino);
    setSalvando(null);
    if (!resultado.ok) return setErro(resultado.erro);
    const nomeDestino = turmas.find((t) => t.id === destino)?.nome ?? 'nova turma';
    onConcluido?.(
      transferencia ? `"${aluno.nome}" transferido para ${nomeDestino}.` : `"${aluno.nome}" vinculado à ${nomeDestino}.`,
    );
  };

  const tirarDaTurma = async () => {
    if (salvando) return;
    if (onEscolher) return onEscolher(null);
    setSalvando('remover');
    setErro(null);
    const resultado = await removerDaTurma(aluno.id);
    setSalvando(null);
    if (!resultado.ok) return setErro(resultado.erro);
    onConcluido?.(`"${aluno.nome}" saiu da ${atual?.nome ?? 'turma'} e ficou sem turma.`);
  };

  return (
    <>
      <Dialog.Title style={styles.title} numberOfLines={2}>
        {transferencia ? 'Transferir aluno' : 'Vincular a uma turma'}
      </Dialog.Title>
      <Dialog.Content style={styles.header}>
        <Text style={styles.nome} numberOfLines={1}>
          {aluno.nome}
        </Text>
        <Text style={styles.atual}>
          {atual ? `Turma atual: ${atual.nome}${atual.ativa ? '' : ' (inativa)'}` : 'Sem turma no momento'}
        </Text>
        <Text style={styles.instrucao}>Escolha a turma de destino:</Text>
      </Dialog.Content>
      <Dialog.ScrollArea style={styles.scrollArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <TurmaPicker
            value={destino}
            onChange={(id) => {
              setDestino(id);
              setErro(null);
            }}
            idade={aluno.idade}
            semTurma={false}
            turmaAtual={aluno.turmaId}
          />
          {transferencia && permitirTirar ? (
            <Button
              mode="text"
              icon="link-variant-off"
              onPress={tirarDaTurma}
              loading={salvando === 'remover'}
              disabled={!!salvando}
              textColor={colors.expense}
              style={styles.remover}
              labelStyle={styles.removerLabel}
              accessibilityLabel={`Tirar ${aluno.nome} da turma e deixar sem turma`}
            >
              Tirar da turma (ficar sem turma)
            </Button>
          ) : null}
        </ScrollView>
      </Dialog.ScrollArea>
      {soConfirmar ? (
        <Text style={styles.aviso}>A transferência só é gravada ao tocar em “Salvar alterações”.</Text>
      ) : null}
      {erro ? (
        <HelperText type="error" visible style={styles.erro} accessibilityLiveRegion="polite">
          {erro}
        </HelperText>
      ) : null}
      <Dialog.Actions style={styles.actions}>
        <Button onPress={onDismiss} disabled={!!salvando} textColor={colors.primary} labelStyle={styles.buttonLabel}>
          Cancelar
        </Button>
        <Button
          mode="contained"
          loading={salvando === 'transferir'}
          // Desabilitado até escolher a turma de destino.
          disabled={!destino || !!salvando}
          onPress={confirmar}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.saveButton}
          labelStyle={styles.buttonLabel}
        >
          Confirmar
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  dialog: {
    maxHeight: '85%',
    borderRadius: 28,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.nunitoBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.black,
  },
  header: {
    gap: 2,
    paddingBottom: 8,
  },
  nome: {
    fontFamily: fonts.interMedium,
    fontSize: 16,
    color: colors.textPrimary,
  },
  atual: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
  instrucao: {
    marginTop: 8,
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.label,
  },
  scrollArea: {
    paddingHorizontal: 0,
    borderColor: colors.line,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  remover: {
    alignSelf: 'center',
    marginTop: 4,
  },
  removerLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
  aviso: {
    paddingHorizontal: 24,
    paddingTop: 10,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  erro: {
    paddingHorizontal: 20,
  },
  actions: {
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  saveButton: {
    borderRadius: 30,
    paddingHorizontal: 8,
  },
  buttonLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 16,
    letterSpacing: 0,
  },
});
