import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { ConteudoDoDialog, DialogComTeclado } from '@/components/DialogComTeclado';
import { FormField } from '@/components/FormField';
import { formFieldStyles } from '@/components/FormScreen';
import { colors, fonts } from '@/theme';

export const OBSERVACAO_MIN = 3;
export const OBSERVACAO_MAX = 300;

type SemAulaDialogProps = {
  /** Data por extenso da aula ("8 de novembro"). */
  dia: string;
  /** Motivo já escrito (editar). */
  observacaoInicial?: string;
  onDismiss: () => void;
  /** Observação válida (já sem espaços nas pontas). Na tela, só fica pendente até o "Salvar". */
  onConfirmar: (observacao: string) => void;
};

/**
 * Pop-up "Não houve aula": pede a observação (motivo) obrigatória. Sem ela, o "Salvar" da tela
 * de lançamento não é liberado. Gravada em `aulas.observacao` por `definir_sem_aula`.
 */
export function SemAulaDialog({ dia, observacaoInicial = '', onDismiss, onConfirmar }: SemAulaDialogProps) {
  const [observacao, setObservacao] = useState(observacaoInicial);
  const [tentou, setTentou] = useState(false);

  const limpa = observacao.trim();
  const valida = limpa.length >= OBSERVACAO_MIN;
  const erro = tentou && !valida ? 'Escreva o motivo de não ter tido aula (pelo menos 3 letras).' : null;

  const confirmar = () => {
    setTentou(true);
    if (valida) onConfirmar(limpa);
  };

  return (
    <Portal>
      <DialogComTeclado visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>Não houve aula?</Dialog.Title>
        <ConteudoDoDialog style={styles.content}>
          <Text style={styles.texto}>
            O dia {dia} fica registrado sem aula: não recebe lançamentos e não conta como aula pendente. Conte o motivo
            para o relatório.
          </Text>
          <FormField
            label="Observação (motivo)"
            value={observacao}
            onChangeText={setObservacao}
            placeholder="Ex.: Culto de Santa Ceia no horário da EBD"
            autoCapitalize="sentences"
            maxLength={OBSERVACAO_MAX}
            multiline
            height={96}
            labelStyle={formFieldStyles.label}
            labelPaddingLeft={4}
            labelGap={6}
            inputTextStyle={formFieldStyles.inputText}
            error={!!erro}
            autoFocus
          />
          <View style={styles.rodapeCampo}>
            {erro ? (
              <HelperText type="error" visible style={[formFieldStyles.helper, styles.flex]}>
                {erro}
              </HelperText>
            ) : (
              <View style={styles.flex} />
            )}
            <Text style={styles.contador}>
              {limpa.length}/{OBSERVACAO_MAX}
            </Text>
          </View>
        </ConteudoDoDialog>
        <View style={styles.actions}>
          <Button
            mode="outlined"
            onPress={onDismiss}
            textColor={colors.primary}
            style={styles.button}
            labelStyle={styles.buttonLabel}
          >
            Cancelar
          </Button>
          <Button
            mode="contained"
            onPress={confirmar}
            buttonColor={colors.primary}
            textColor={colors.white}
            style={styles.button}
            labelStyle={styles.buttonLabel}
          >
            Confirmar
          </Button>
        </View>
      </DialogComTeclado>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 28,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.nunitoBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.black,
    textAlign: 'center',
  },
  content: {
    gap: 10,
  },
  texto: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.subtext,
    textAlign: 'center',
  },
  flex: {
    flex: 1,
  },
  rodapeCampo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -4,
  },
  contador: {
    paddingRight: 4,
    fontFamily: fonts.interRegular,
    fontSize: 11,
    color: colors.subtext,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  button: {
    flex: 1,
    borderRadius: 30,
    borderColor: colors.primary,
  },
  buttonLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
});
