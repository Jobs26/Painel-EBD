import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Icon, Portal, Text } from 'react-native-paper';

import { Calendario } from '@/components/Calendario';
import { dataNumerica, diaDaSemana } from '@/data/relatorio';
import { colors, fonts } from '@/theme';

type DataDialogProps = {
  titulo: string;
  /** Data já escolhida ("AAAA-MM-DD") ou null. */
  inicial: string | null;
  /** Primeiro e último dia permitidos (os outros ficam apagados no calendário). */
  min: string;
  max: string;
  /** Texto curto sobre os limites ("Entre a Aula 02 (05/10) e hoje."). */
  descricao?: string;
  /** Atalho para uma data sugerida (ex.: uma semana depois da aula anterior). */
  sugestao?: string | null;
  onDismiss: () => void;
  onConfirmar: (iso: string) => void;
};

/**
 * Pop-up de UMA data no mesmo calendário da "Faixa de datas" (ano, mês e dia, sem digitar). Só
 * os dias entre `min` e `max` podem ser tocados. Usado na data da aula (lançamento).
 */
export function DataDialog({ titulo, inicial, min, max, descricao, sugestao, onDismiss, onConfirmar }: DataDialogProps) {
  const [data, setData] = useState<string | null>(inicial);
  const [salto, setSalto] = useState({ chave: 0, mes: inicial ?? sugestao ?? (max < min ? min : max) });

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>{titulo}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {descricao ? <Text style={styles.texto}>{descricao}</Text> : null}
            <View
              style={styles.quadro}
              accessible
              accessibilityLabel={data ? `Data escolhida: ${dataNumerica(data)}, ${diaDaSemana(data)}` : 'Nenhuma data escolhida'}
              accessibilityLiveRegion="polite"
            >
              <Icon source="calendar-check-outline" size={22} color={data ? colors.primary : colors.subtext} />
              <View style={styles.flex}>
                <Text style={[styles.quadroData, !data && styles.quadroVazio]}>{data ? dataNumerica(data) : '—'}</Text>
                <Text style={styles.quadroDia}>{data ? diaDaSemana(data) : 'toque no dia no calendário'}</Text>
              </View>
            </View>

            <View style={styles.calendario}>
              <Calendario
                key={salto.chave}
                mesInicial={salto.mes}
                selecao={{ inicio: data, fim: data }}
                min={min}
                max={max}
                onEscolherDia={setData}
              />
            </View>

            {sugestao && sugestao !== data ? (
              <View style={styles.atalhos}>
                <Button
                  compact
                  mode="text"
                  icon="calendar-star"
                  textColor={colors.primary}
                  labelStyle={styles.atalhoLabel}
                  onPress={() => {
                    setData(sugestao);
                    setSalto((s) => ({ chave: s.chave + 1, mes: sugestao }));
                  }}
                >
                  {`Sugestão: ${diaDaSemana(sugestao)}, ${dataNumerica(sugestao)}`}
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
            onPress={() => data && onConfirmar(data)}
            disabled={!data}
            buttonColor={colors.primary}
            textColor={colors.white}
            style={styles.button}
            labelStyle={styles.buttonLabel}
          >
            Usar data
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
  flex: {
    flex: 1,
  },
  texto: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.subtext,
    textAlign: 'center',
  },
  quadro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.white,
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
  atalhos: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: -4,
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
