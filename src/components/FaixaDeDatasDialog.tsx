import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Icon, Portal, Text } from 'react-native-paper';

import { Calendario, faixaCompleta, tocarDiaNaFaixa } from '@/components/Calendario';
import { dataNumerica, diaDaSemana, hojeIso, type Intervalo } from '@/data/relatorio';
import { colors, fonts } from '@/theme';

type FaixaDeDatasDialogProps = {
  /** Faixa já escolhida (ou o período atual), para começar preenchido. */
  inicial: Intervalo;
  onDismiss: () => void;
  onConfirmar: (faixa: Intervalo) => void;
  /** Padrão: "Faixa de datas" (filtros). */
  titulo?: string;
  /** Texto curto acima dos quadros. */
  descricao?: string;
  /** Atalho "Só hoje" (filtros). */
  atalhoHoje?: boolean;
  /** Padrão: "Aplicar". */
  rotuloConfirmar?: string;
};

type Ponta = 'inicio' | 'fim';

/**
 * Pop-up "Faixa de datas" dos filtros de período: escolhe a data inicial e a final num
 * CALENDÁRIO (ano, mês e dia), sem digitar. Toque no início, depois no fim; os dias entre eles
 * ficam marcados. Os quadros "Data inicial"/"Data final" escolhem qual ponta o próximo toque muda.
 * Também escolhe as datas do PERÍODO DE AULAS (`PeriodoDialog`), com outro título e sem "Só hoje".
 */
export function FaixaDeDatasDialog({
  inicial,
  onDismiss,
  onConfirmar,
  titulo = 'Faixa de datas',
  descricao,
  atalhoHoje = true,
  rotuloConfirmar = 'Aplicar',
}: FaixaDeDatasDialogProps) {
  const [selecao, setSelecao] = useState<{ inicio: string | null; fim: string | null }>({
    inicio: inicial.inicio,
    fim: inicial.fim,
  });
  const [editando, setEditando] = useState<Ponta>('inicio');
  // Tocar num quadro leva o calendário até o mês daquela data (remonta o calendário).
  const [salto, setSalto] = useState({ chave: 0, mes: inicial.inicio });

  const faixa = faixaCompleta(selecao);
  const dias = faixa ? Math.round((Date.parse(faixa.fim) - Date.parse(faixa.inicio)) / 86_400_000) + 1 : 0;

  const escolherPonta = (p: Ponta) => {
    setEditando(p);
    const data = selecao[p] ?? selecao.inicio;
    if (data) setSalto((s) => ({ chave: s.chave + 1, mes: data }));
  };

  const quadro = (p: Ponta) => {
    const data = selecao[p];
    const ativo = editando === p;
    const rotulo = p === 'inicio' ? 'Data inicial' : 'Data final';
    return (
      <Pressable
        onPress={() => escolherPonta(p)}
        accessibilityRole="button"
        accessibilityLabel={`${rotulo}: ${data ? dataNumerica(data) : 'não escolhida'}. ${ativo ? 'Escolhendo agora no calendário' : 'Tocar para escolher no calendário'}`}
        accessibilityState={{ selected: ativo }}
        style={({ pressed }) => [styles.quadro, ativo && styles.quadroAtivo, pressed && styles.pressed]}
      >
        <Text style={[styles.quadroRotulo, ativo && styles.quadroRotuloAtivo]}>{rotulo}</Text>
        <Text style={[styles.quadroData, !data && styles.quadroVazio]}>{data ? dataNumerica(data) : '—'}</Text>
        <Text style={styles.quadroDia} numberOfLines={1}>
          {data ? diaDaSemana(data) : ativo ? 'toque no calendário' : ' '}
        </Text>
      </Pressable>
    );
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>{titulo}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {descricao ? <Text style={styles.texto}>{descricao}</Text> : null}
            <View style={styles.quadros}>
              {quadro('inicio')}
              <Icon source="arrow-right" size={18} color={colors.subtext} />
              {quadro('fim')}
            </View>

            <View style={styles.calendario}>
              <Calendario
                key={salto.chave}
                mesInicial={salto.mes}
                selecao={selecao}
                onEscolherDia={(iso) => {
                  const r = tocarDiaNaFaixa(selecao, editando, iso);
                  setSelecao(r.selecao);
                  setEditando(r.editando);
                }}
              />
            </View>

            <Text style={styles.texto} accessibilityLiveRegion="polite">
              {faixa
                ? `${dias} ${dias === 1 ? 'dia' : 'dias'} · de ${dataNumerica(faixa.inicio)} a ${dataNumerica(faixa.fim)} (inclusive)`
                : 'Agora toque na data final.'}
            </Text>
            {atalhoHoje ? (
              <View style={styles.atalhos}>
                <Button
                  compact
                  mode="text"
                  icon="calendar-today"
                  textColor={colors.primary}
                  labelStyle={styles.atalhoLabel}
                  onPress={() => {
                    const hoje = hojeIso();
                    setSelecao({ inicio: hoje, fim: hoje });
                    setEditando('inicio');
                    setSalto((s) => ({ chave: s.chave + 1, mes: hoje }));
                  }}
                >
                  Só hoje
                </Button>
              </View>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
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
            onPress={() => faixa && onConfirmar(faixa)}
            disabled={!faixa}
            buttonColor={colors.primary}
            textColor={colors.white}
            style={styles.button}
            labelStyle={styles.buttonLabel}
          >
            {rotuloConfirmar}
          </Button>
        </View>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    maxWidth: 440,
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
  scrollArea: {
    paddingHorizontal: 0,
    borderTopWidth: 0,
    borderBottomWidth: 0,
  },
  content: {
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  quadros: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quadro: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.fieldBackground,
  },
  quadroAtivo: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  pressed: {
    opacity: 0.7,
  },
  quadroRotulo: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.subtext,
  },
  quadroRotuloAtivo: {
    color: colors.primary,
  },
  quadroData: {
    fontFamily: fonts.nunitoBold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  quadroVazio: {
    color: colors.subtext,
  },
  quadroDia: {
    fontFamily: fonts.interRegular,
    fontSize: 11,
    color: colors.subtext,
  },
  calendario: {
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  texto: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.subtext,
    textAlign: 'center',
  },
  atalhos: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: -8,
  },
  atalhoLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 20,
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
