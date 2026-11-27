import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText } from 'react-native-paper';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormField } from '@/components/FormField';
import { FormScreen, FormStep, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useEscola } from '@/data/EscolaContext';
import { IDADE_MAXIMA, NOME_FAIXA_MAX, descricaoIdade, mesmoNome, type FaixaEtaria } from '@/data/turmas';
import { colors, fonts } from '@/theme';

type FaixaEtariaFormProps = {
  /** Faixa a editar. Sem ela, o formulário cadastra uma nova faixa. */
  faixa?: FaixaEtaria;
};

const texto = (n: number | null | undefined) => (n == null ? '' : String(n));
const numero = (v: string) => (v === '' ? null : Number(v));

/** Cadastro/edição de faixa etária (Perfil → Faixas etárias). Regras em `src/data/turmas.ts`. */
export function FaixaEtariaForm({ faixa }: FaixaEtariaFormProps) {
  const { faixas, turmas, criarFaixa, atualizarFaixa, excluirFaixa, avisar } = useEscola();

  const [nome, setNome] = useState(faixa?.nome ?? '');
  const [minima, setMinima] = useState(texto(faixa?.idadeMinima));
  const [maxima, setMaxima] = useState(texto(faixa?.idadeMaxima));
  const [tentouSalvar, setTentouSalvar] = useState(false);
  // Mínima > máxima só é conferido ao sair do campo (ou ao salvar): ao digitar "11" na
  // máxima, o "1" intermediário não deve marcar os campos como erro.
  const [idadesConferidas, setIdadesConferidas] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  const nomeLimpo = nome.trim();
  const nomeDuplicado = faixas.some((f) => f.id !== faixa?.id && mesmoNome(f.nome, nomeLimpo));
  const nomeCurto = nomeLimpo.length < 2;
  const nomeOk = !nomeCurto && !nomeDuplicado;

  const idadeMinima = numero(minima);
  const idadeMaxima = numero(maxima);
  const foraDoLimite = [idadeMinima, idadeMaxima].some((n) => n !== null && n > IDADE_MAXIMA);
  const invertida = idadeMinima !== null && idadeMaxima !== null && idadeMinima > idadeMaxima;
  const idadesOk = !foraDoLimite && !invertida;
  const mostrarInvertida = invertida && (idadesConferidas || tentouSalvar);

  const turmasUsando = faixa ? turmas.filter((t) => t.faixaEtariaId === faixa.id).length : 0;
  const alterado =
    nome !== (faixa?.nome ?? '') || minima !== texto(faixa?.idadeMinima) || maxima !== texto(faixa?.idadeMaxima);

  const limparErro = () => setErro(null);

  const salvar = async () => {
    if (salvando) return;
    setTentouSalvar(true);
    setErro(null);
    if (!nomeOk || !idadesOk) return;
    setSalvando(true);
    const dados = { nome: nomeLimpo, idadeMinima, idadeMaxima };
    const resultado = faixa ? await atualizarFaixa(faixa.id, dados) : await criarFaixa(dados);
    setSalvando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    avisar('faixas', faixa ? `Faixa "${nomeLimpo}" atualizada.` : `Faixa "${nomeLimpo}" cadastrada.`);
    sairDoFormulario('/perfil/faixas');
  };

  const excluir = async () => {
    if (!faixa) return;
    setConfirmarExclusao(false);
    setSalvando(true);
    const resultado = await excluirFaixa(faixa.id);
    setSalvando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    avisar('faixas', `Faixa "${faixa.nome}" excluída.`);
    sairDoFormulario('/perfil/faixas');
  };

  const campo = {
    height: 48,
    labelStyle: formFieldStyles.label,
    labelPaddingLeft: 4,
    labelGap: 6,
    inputTextStyle: formFieldStyles.inputText,
    keyboardType: 'number-pad' as const,
    maxLength: 3,
    placeholder: 'Anos',
  };

  const previa = descricaoIdade({ idadeMinima, idadeMaxima });

  return (
    <FormScreen
      title={faixa ? 'Editar faixa etária' : 'Nova faixa etária'}
      fallbackHref="/perfil/faixas"
      dirty={alterado && !salvando}
      footer={
        <PrimaryButton
          title={salvando ? 'Salvando…' : faixa ? 'Salvar alterações' : 'Salvar faixa'}
          width={240}
          height={48}
          loading={salvando}
          disabled={salvando || (!!faixa && !alterado)}
          onPress={salvar}
          labelStyle={formFieldStyles.saveLabel}
        />
      }
    >
      <FormStep numero={1} titulo="Nome da faixa" concluida={nomeOk}>
        <FormField
          label="Nome da faixa"
          labelStyle={formFieldStyles.hiddenLabel}
          value={nome}
          onChangeText={(v) => {
            setNome(v);
            limparErro();
          }}
          placeholder="Ex.: Juniores, Casais, Primários..."
          autoCapitalize="sentences"
          maxLength={NOME_FAIXA_MAX}
          height={48}
          inputTextStyle={formFieldStyles.inputText}
          error={nomeDuplicado || (tentouSalvar && nomeCurto)}
        />
        {nomeDuplicado ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Já existe uma faixa etária com esse nome.
          </HelperText>
        ) : tentouSalvar && nomeCurto ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Informe o nome da faixa (pelo menos 2 letras).
          </HelperText>
        ) : null}
      </FormStep>

      <FormStep
        numero={2}
        titulo="Idades"
        subtitulo="Opcional — usadas para recomendar a turma do aluno."
        concluida={idadesOk && (idadeMinima !== null || idadeMaxima !== null)}
      >
        <View style={styles.row}>
          <FormField
            {...campo}
            containerStyle={styles.flex}
            label="Idade mínima"
            value={minima}
            onChangeText={(v) => {
              setMinima(v.replace(/\D/g, '').slice(0, 3));
              setIdadesConferidas(false);
              limparErro();
            }}
            onBlur={() => setIdadesConferidas(true)}
            error={mostrarInvertida || (idadeMinima !== null && idadeMinima > IDADE_MAXIMA)}
          />
          <FormField
            {...campo}
            containerStyle={styles.flex}
            label="Idade máxima"
            value={maxima}
            onChangeText={(v) => {
              setMaxima(v.replace(/\D/g, '').slice(0, 3));
              setIdadesConferidas(false);
              limparErro();
            }}
            onBlur={() => setIdadesConferidas(true)}
            error={mostrarInvertida || (idadeMaxima !== null && idadeMaxima > IDADE_MAXIMA)}
          />
        </View>
        {foraDoLimite ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            As idades vão de 0 a {IDADE_MAXIMA} anos.
          </HelperText>
        ) : mostrarInvertida ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            A idade mínima não pode ser maior que a máxima.
          </HelperText>
        ) : invertida ? null : (
          <HelperText type="info" visible style={formFieldStyles.helper}>
            {previa ? `Faixa: ${previa}.` : 'Sem idades: a faixa não recomenda turma pela idade.'}
          </HelperText>
        )}
      </FormStep>

      {erro ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {erro}
        </HelperText>
      ) : null}

      {faixa ? (
        <View style={styles.exclusao}>
          <Button
            mode="outlined"
            icon="trash-can-outline"
            onPress={() => setConfirmarExclusao(true)}
            disabled={salvando || turmasUsando > 0}
            textColor={colors.expense}
            style={[styles.excluir, turmasUsando > 0 && styles.excluirDesligado]}
            labelStyle={styles.excluirLabel}
          >
            Excluir faixa etária
          </Button>
          {turmasUsando > 0 ? (
            <HelperText type="info" visible style={styles.centro}>
              {turmasUsando === 1 ? '1 turma usa' : `${turmasUsando} turmas usam`} esta faixa: para tirá-la do
              cadastro de turmas, desative na lista.
            </HelperText>
          ) : null}
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirmarExclusao}
        title={`Excluir "${faixa?.nome}"?`}
        message="A faixa será apagada de vez. Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setConfirmarExclusao(false)}
        onConfirm={excluir}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  exclusao: {
    alignItems: 'center',
    gap: 4,
  },
  excluir: {
    borderRadius: 30,
    borderColor: colors.expense,
  },
  excluirDesligado: {
    opacity: 0.5,
  },
  excluirLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  centro: {
    textAlign: 'center',
  },
});
