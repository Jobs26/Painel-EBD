import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, HelperText, Portal } from 'react-native-paper';

import { AlunoSelector } from '@/components/AlunoSelector';
import { DialogComTeclado } from '@/components/DialogComTeclado';
import { RolagemComTeclado } from '@/components/RolagemComTeclado';
import type { Turma } from '@/data/turmas';
import { useEscola } from '@/data/EscolaContext';
import { colors, fonts } from '@/theme';

type VincularAlunosDialogProps = {
  turma: Turma | null;
  onDismiss: () => void;
  onSaved: (quantidade: number) => void;
};

/** Pop-up para vincular/desvincular alunos de uma turma já cadastrada. */
export function VincularAlunosDialog({ turma, onDismiss, onSaved }: VincularAlunosDialogProps) {
  return (
    <Portal>
      <DialogComTeclado visible={!!turma} onDismiss={onDismiss} style={styles.dialog}>
        {/* `key` recria o conteúdo a cada turma aberta, reiniciando a seleção. */}
        {turma ? <Conteudo key={turma.id} turma={turma} onDismiss={onDismiss} onSaved={onSaved} /> : null}
      </DialogComTeclado>
    </Portal>
  );
}

function Conteudo({ turma, onDismiss, onSaved }: VincularAlunosDialogProps & { turma: Turma }) {
  const { alunos, definirAlunos } = useEscola();
  // Começa com os alunos ativos que já estão na turma.
  const [selecionados, setSelecionados] = useState(() =>
    alunos.filter((a) => a.ativo && a.turmaId === turma.id).map((a) => a.id),
  );

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    const resultado = await definirAlunos(turma.id, selecionados);
    setSalvando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    onSaved(selecionados.length);
  };

  return (
    <>
      <Dialog.Title style={styles.title}>Vincular alunos · {turma.nome}</Dialog.Title>
      <Dialog.ScrollArea style={styles.scrollArea}>
        <RolagemComTeclado ajustarAoConteudo margem={8} contentContainerStyle={styles.scrollContent}>
          <AlunoSelector turmaId={turma.id} selecionados={selecionados} onChange={setSelecionados} />
        </RolagemComTeclado>
      </Dialog.ScrollArea>
      {erro ? (
        <HelperText type="error" visible style={styles.erro}>
          {erro}
        </HelperText>
      ) : null}
      <Dialog.Actions style={styles.actions}>
        <Button onPress={onDismiss} textColor={colors.primary} labelStyle={styles.buttonLabel}>
          Cancelar
        </Button>
        <Button
          mode="contained"
          loading={salvando}
          disabled={salvando}
          onPress={salvar}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.saveButton}
          labelStyle={styles.buttonLabel}
        >
          Salvar
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  // A altura máxima vem do DialogComTeclado (espaço livre da tela, acima do teclado).
  dialog: {
    borderRadius: 28,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.nunitoBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.black,
  },
  scrollArea: {
    paddingHorizontal: 0,
    borderColor: colors.line,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 12,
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
