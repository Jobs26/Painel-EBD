import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { ConteudoDoDialog, DialogComTeclado } from '@/components/DialogComTeclado';
import { FormField } from '@/components/FormField';
import { formFieldStyles } from '@/components/FormScreen';
import { useEscola } from '@/data/EscolaContext';
import type { TipoDespesa } from '@/data/gastos';
import { colors, fonts } from '@/theme';

type TipoDespesaDialogProps = {
  /** Tipo a editar. Sem ele, cadastra um novo. */
  tipo?: TipoDespesa;
  onDismiss: () => void;
  /** Gravou (mensagem para o aviso da lista). */
  onSalvo: (mensagem: string) => void;
};

/**
 * Pop-up de cadastro/edição de tipo de despesa (POST /expense-types, PUT /expense-types/:id).
 * Na edição também dá para excluir — o banco só deixa se nenhum gasto usar o tipo.
 */
export function TipoDespesaDialog({ tipo, onDismiss, onSalvo }: TipoDespesaDialogProps) {
  const { tiposDespesa, criarTipoDespesa, atualizarTipoDespesa, excluirTipoDespesa } = useEscola();
  const [nome, setNome] = useState(tipo?.nome ?? '');
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  const limpo = nome.trim();
  const repetido = tiposDespesa.some(
    (t) => t.id !== tipo?.id && t.nome.trim().toLocaleLowerCase('pt-BR') === limpo.toLocaleLowerCase('pt-BR'),
  );
  const erroNome =
    limpo.length < 2
      ? tentou
        ? 'Informe o nome do tipo (pelo menos 2 letras).'
        : null
      : repetido
        ? 'Já existe um tipo de despesa com esse nome.'
        : null;
  const mensagem = erroServidor ?? erroNome;
  const semMudanca = !!tipo && limpo === tipo.nome;

  const salvar = async () => {
    setTentou(true);
    if (limpo.length < 2 || repetido || semMudanca) return;
    setSalvando(true);
    const r = tipo ? await atualizarTipoDespesa(tipo.id, limpo) : await criarTipoDespesa(limpo);
    setSalvando(false);
    if (!r.ok) {
      setErroServidor(r.erro);
      return;
    }
    onSalvo(tipo ? `Tipo "${limpo}" atualizado.` : `Tipo "${limpo}" cadastrado.`);
  };

  const excluir = async () => {
    if (!tipo) return;
    setSalvando(true);
    const r = await excluirTipoDespesa(tipo.id);
    setSalvando(false);
    if (!r.ok) {
      setConfirmandoExclusao(false);
      setErroServidor(r.erro);
      return;
    }
    onSalvo(`Tipo "${tipo.nome}" excluído.`);
  };

  return (
    <Portal>
      <DialogComTeclado visible onDismiss={salvando ? undefined : onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>
          {confirmandoExclusao ? `Excluir "${tipo?.nome}"?` : tipo ? 'Editar tipo de despesa' : 'Novo tipo de despesa'}
        </Dialog.Title>
        <ConteudoDoDialog style={styles.content}>
          {confirmandoExclusao ? (
            <Text style={styles.texto}>
              Só é possível excluir um tipo que nenhum gasto usa. Se houver gastos com ele, inative em vez de excluir.
            </Text>
          ) : (
            <>
              <Text style={styles.texto}>Aparece como opção no campo “Categoria” ao lançar um gasto.</Text>
              <FormField
                label="Nome do tipo"
                value={nome}
                onChangeText={(v) => {
                  setNome(v);
                  setErroServidor(null);
                }}
                placeholder="Ex.: Limpeza"
                autoCapitalize="sentences"
                maxLength={40}
                height={48}
                labelStyle={formFieldStyles.label}
                labelPaddingLeft={4}
                labelGap={6}
                inputTextStyle={formFieldStyles.inputText}
                error={!!mensagem}
                editable={!salvando}
              />
              {mensagem ? (
                <HelperText type="error" visible style={formFieldStyles.helper}>
                  {mensagem}
                </HelperText>
              ) : null}
            </>
          )}
        </ConteudoDoDialog>
        <View style={styles.actions}>
          <Button
            mode="outlined"
            onPress={confirmandoExclusao ? () => setConfirmandoExclusao(false) : onDismiss}
            disabled={salvando}
            textColor={colors.primary}
            style={styles.button}
            labelStyle={styles.buttonLabel}
          >
            {confirmandoExclusao ? 'Voltar' : 'Cancelar'}
          </Button>
          <Button
            mode="contained"
            onPress={confirmandoExclusao ? excluir : salvar}
            disabled={salvando || (!confirmandoExclusao && (semMudanca || repetido))}
            loading={salvando}
            buttonColor={confirmandoExclusao ? colors.expense : colors.primary}
            textColor={colors.white}
            style={[styles.button, confirmandoExclusao && styles.buttonExcluir]}
            labelStyle={styles.buttonLabel}
          >
            {confirmandoExclusao ? 'Excluir' : tipo ? 'Salvar' : 'Cadastrar'}
          </Button>
        </View>
        {tipo && !confirmandoExclusao ? (
          <Button
            mode="text"
            icon="trash-can-outline"
            onPress={() => {
              setErroServidor(null);
              setConfirmandoExclusao(true);
            }}
            disabled={salvando}
            textColor={colors.expense}
            style={styles.excluir}
            labelStyle={styles.excluirLabel}
          >
            Excluir tipo
          </Button>
        ) : null}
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
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  button: {
    flex: 1,
    borderRadius: 30,
    borderColor: colors.primary,
  },
  buttonExcluir: {
    borderColor: colors.expense,
  },
  buttonLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  excluir: {
    alignSelf: 'center',
    marginBottom: 12,
  },
  excluirLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
});
