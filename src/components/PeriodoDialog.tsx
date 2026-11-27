import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';

import { CampoCalendario } from '@/components/CampoCalendario';
import { ConteudoDoDialog, DialogComTeclado } from '@/components/DialogComTeclado';
import { FaixaDeDatasDialog } from '@/components/FaixaDeDatasDialog';
import { FormField } from '@/components/FormField';
import { formFieldStyles } from '@/components/FormScreen';
import { useEscola } from '@/data/EscolaContext';
import {
  NOME_PERIODO_MAX,
  aulasDoPeriodo,
  datasDoPeriodo,
  diasEntre,
  domingosEntre,
  erroDaQuantidadeDeAulas,
  errosDoPeriodo,
  minimoDeAulas,
  sugestaoDePeriodo,
  type Intervalo,
  type PeriodoAula,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';

type PeriodoDialogProps = {
  /** Período a editar (só aberto). Sem ele, cadastra um novo. */
  periodo?: PeriodoAula;
  onDismiss: () => void;
  /** Gravou: o período e a mensagem para o aviso da tela. */
  onSalvo: (periodo: PeriodoAula, mensagem: string) => void;
  /** Excluiu (só na edição). */
  onExcluido?: (mensagem: string) => void;
};

const somenteDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 3);

/**
 * Pop-up "Novo período de aulas" / "Editar período" (POST/PUT /lesson-periods): nome, DATAS
 * (escolhidas no mesmo calendário da "Faixa de datas" dos filtros, sem digitar) e a QUANTIDADE
 * DE AULAS (obrigatória). Ao cadastrar, o banco cria as aulas numeradas (Aula 01..N) sem data —
 * a data de cada uma é informada no lançamento. Na edição, aumentar cria aulas no fim e diminuir
 * remove as últimas (só se estiverem vazias). O período não pode ter dias em comum com outro (o
 * banco também recusa); pode ser futuro. Excluir: só sem aulas lançadas nem gastos.
 */
export function PeriodoDialog({ periodo, onDismiss, onSalvo, onExcluido }: PeriodoDialogProps) {
  const { periodos, aulas, relatorios, criarPeriodo, atualizarPeriodo, excluirPeriodo } = useEscola();
  const quantidadeAtual = periodo ? aulasDoPeriodo(periodo.id, aulas).length : 0;
  const minimo = periodo ? minimoDeAulas(periodo.id, aulas, relatorios) : 0;

  const [inicial] = useState(() => periodo ?? { nome: '', ...sugestaoDePeriodo(periodos) });
  const [nome, setNome] = useState(inicial.nome);
  const [datas, setDatas] = useState<Intervalo>({ inicio: inicial.inicio, fim: inicial.fim });
  const [quantidade, setQuantidade] = useState(periodo && quantidadeAtual > 0 ? String(quantidadeAtual) : '');
  const [escolhendoDatas, setEscolhendoDatas] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [saiuDaQuantidade, setSaiuDaQuantidade] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  const qtd = quantidade === '' ? null : Number(quantidade);
  const erros = errosDoPeriodo({ nome, inicio: datas.inicio, fim: datas.fim }, periodos, periodo?.id);
  const erroQtd = erroDaQuantidadeDeAulas(qtd, datas.inicio <= datas.fim ? datas : null, minimo);
  const erroNome = tentou ? erros.nome : null;
  const erroDatas = erros.datas;
  // A quantidade só marca erro ao sair do campo ou ao tentar salvar (nunca no meio da digitação).
  const erroQuantidade = tentou || saiuDaQuantidade ? erroQtd : null;
  const dias = diasEntre(datas.inicio, datas.fim);
  const domingos = domingosEntre(datas.inicio, datas.fim);
  const semMudanca =
    !!periodo &&
    nome.trim() === periodo.nome &&
    datas.inicio === periodo.inicio &&
    datas.fim === periodo.fim &&
    qtd === quantidadeAtual;

  const limpar = () => setErroServidor(null);

  const salvar = async () => {
    setTentou(true);
    if (erros.nome || erros.datas || erroQtd || !qtd || semMudanca) return;
    const dados = { nome: nome.trim(), inicio: datas.inicio, fim: datas.fim, quantidadeAulas: qtd };
    setSalvando(true);
    const r = periodo ? await atualizarPeriodo(periodo.id, dados) : await criarPeriodo(dados);
    setSalvando(false);
    if (!r.ok) {
      setErroServidor(r.erro);
      return;
    }
    const aulasTexto = `${qtd} ${qtd === 1 ? 'aula' : 'aulas'}`;
    onSalvo(
      r.dado,
      periodo
        ? `Período "${r.dado.nome}" atualizado (${aulasTexto}).`
        : `Período "${r.dado.nome}" cadastrado com ${aulasTexto} para lançar.`,
    );
  };

  const excluir = async () => {
    if (!periodo) return;
    setSalvando(true);
    const r = await excluirPeriodo(periodo.id);
    setSalvando(false);
    if (!r.ok) {
      setConfirmandoExclusao(false);
      setErroServidor(r.erro);
      return;
    }
    onExcluido?.(`Período "${periodo.nome}" excluído.`);
  };

  return (
    <Portal>
      {/* O calendário das datas fica no lugar do pop-up (sem dois fundos escuros). */}
      <DialogComTeclado visible={!escolhendoDatas} onDismiss={salvando ? undefined : onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>
          {confirmandoExclusao ? `Excluir "${periodo?.nome}"?` : periodo ? 'Editar período' : 'Novo período de aulas'}
        </Dialog.Title>
        <ConteudoDoDialog style={styles.content}>
          {confirmandoExclusao ? (
            <Text style={styles.texto}>
              Só é possível excluir um período sem lançamentos e sem gastos ({periodo ? datasDoPeriodo(periodo) : ''}).
            </Text>
          ) : (
            <>
              <Text style={styles.texto}>
                Informe as datas e quantas aulas o período terá: as aulas ficam prontas para lançar, e a data de cada
                uma é escolhida no lançamento.
              </Text>
              <FormField
                label="Nome do período"
                value={nome}
                onChangeText={(v) => {
                  setNome(v);
                  limpar();
                }}
                placeholder="Ex.: 1º semestre de 2027"
                autoCapitalize="sentences"
                maxLength={NOME_PERIODO_MAX}
                height={48}
                labelStyle={formFieldStyles.label}
                labelPaddingLeft={4}
                labelGap={6}
                inputTextStyle={formFieldStyles.inputText}
                error={!!erroNome}
                editable={!salvando}
              />
              {erroNome ? (
                <HelperText type="error" visible style={formFieldStyles.helper}>
                  {erroNome}
                </HelperText>
              ) : null}

              <CampoCalendario
                label="Datas do período"
                valor={datasDoPeriodo(datas)}
                detalhe={`${dias} ${dias === 1 ? 'dia' : 'dias'} · ${domingos} ${domingos === 1 ? 'domingo' : 'domingos'}`}
                placeholder="Escolher no calendário"
                icon="calendar-range"
                onPress={() => {
                  limpar();
                  setEscolhendoDatas(true);
                }}
                error={!!erroDatas}
                disabled={salvando}
              />
              {erroDatas ? (
                <HelperText type="error" visible style={formFieldStyles.helper}>
                  {erroDatas}
                </HelperText>
              ) : null}

              <FormField
                label="Quantidade de aulas *"
                value={quantidade}
                onChangeText={(v) => {
                  setQuantidade(somenteDigitos(v));
                  setSaiuDaQuantidade(false);
                  limpar();
                }}
                onBlur={() => setSaiuDaQuantidade(true)}
                placeholder={domingos > 0 ? `Ex.: ${domingos}` : 'Ex.: 13'}
                keyboardType="number-pad"
                maxLength={3}
                height={48}
                labelStyle={formFieldStyles.label}
                labelPaddingLeft={4}
                labelGap={6}
                inputTextStyle={formFieldStyles.inputText}
                error={!!erroQuantidade}
                editable={!salvando}
              />
              {erroQuantidade ? (
                <HelperText type="error" visible style={formFieldStyles.helper}>
                  {erroQuantidade}
                </HelperText>
              ) : (
                <View style={styles.dica}>
                  <Text style={styles.dicaTexto}>
                    {periodo && minimo > 0
                      ? `Mínimo ${minimo} (a Aula ${String(minimo).padStart(2, '0')} já tem data ou lançamento).`
                      : domingos > 0
                        ? `Há ${domingos} ${domingos === 1 ? 'domingo' : 'domingos'} entre as datas.`
                        : 'Uma aula por dia, no máximo.'}
                  </Text>
                  {domingos > 0 && String(domingos) !== quantidade && domingos >= minimo ? (
                    <Button
                      compact
                      mode="text"
                      onPress={() => {
                        setQuantidade(String(domingos));
                        setSaiuDaQuantidade(true);
                        limpar();
                      }}
                      disabled={salvando}
                      textColor={colors.primary}
                      labelStyle={styles.dicaBotao}
                      accessibilityLabel={`Usar ${domingos} aulas, uma por domingo`}
                    >
                      {`Usar ${domingos}`}
                    </Button>
                  ) : null}
                </View>
              )}
            </>
          )}
          {erroServidor ? (
            <HelperText type="error" visible style={formFieldStyles.helper}>
              {erroServidor}
            </HelperText>
          ) : null}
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
            disabled={salvando || (!confirmandoExclusao && semMudanca)}
            loading={salvando}
            buttonColor={confirmandoExclusao ? colors.expense : colors.primary}
            textColor={colors.white}
            style={[styles.button, confirmandoExclusao && styles.buttonExcluir]}
            labelStyle={styles.buttonLabel}
          >
            {confirmandoExclusao ? 'Excluir' : periodo ? 'Salvar' : 'Cadastrar'}
          </Button>
        </View>
        {periodo && onExcluido && !confirmandoExclusao ? (
          <Button
            mode="text"
            icon="trash-can-outline"
            onPress={() => {
              limpar();
              setConfirmandoExclusao(true);
            }}
            disabled={salvando}
            textColor={colors.expense}
            style={styles.excluir}
            labelStyle={styles.excluirLabel}
          >
            Excluir período
          </Button>
        ) : null}
      </DialogComTeclado>

      {escolhendoDatas ? (
        <FaixaDeDatasDialog
          titulo="Datas do período"
          descricao="Toque na data inicial e depois na final. Não pode ter dias em comum com outro período."
          atalhoHoje={false}
          rotuloConfirmar="Usar datas"
          inicial={datas}
          onDismiss={() => setEscolhendoDatas(false)}
          onConfirmar={(faixa) => {
            setDatas(faixa);
            setEscolhendoDatas(false);
          }}
        />
      ) : null}
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    maxWidth: 480,
    width: '92%',
    alignSelf: 'center',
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
  dica: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: -6,
    paddingLeft: 4,
    minHeight: 32,
  },
  dicaTexto: {
    flexShrink: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  dicaBotao: {
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
    letterSpacing: 0,
    marginHorizontal: 8,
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
