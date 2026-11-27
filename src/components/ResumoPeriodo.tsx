import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Text } from 'react-native-paper';

import type { Balanco } from '@/data/gastos';
import type { Totais } from '@/data/relatorio';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';

const ITENS: { chave: keyof Omit<Totais, 'ofertas' | 'matriculados'>; label: string }[] = [
  { chave: 'presentes', label: 'Presentes' },
  { chave: 'visitantes', label: 'Visitantes' },
  { chave: 'total', label: 'Total' },
  { chave: 'biblias', label: 'Bíblias' },
  { chave: 'revistas', label: 'Revistas' },
];

const media = (valor: number, aulas: number) => (aulas > 0 ? Math.round(valor / aulas) : 0);

type ResumoPeriodoProps = {
  /** Somas dos lançamentos do período de aulas (presença, bíblias, revistas…). */
  totais: Totais;
  /** Aulas com lançamento. */
  aulas: number;
  /** Balanço SÓ deste período vindo do servidor (null = carregando). */
  balanco: Balanco | null;
  erroBalanco?: string | null;
  onTentarDeNovo?: () => void;
  /** Abre a tela de Gastos do período. */
  onGastos: () => void;
  /** 'periodo' = um período de aulas; 'intervalo' = datas do filtro (dia, semana, mês, ano, faixa). */
  escopo?: 'periodo' | 'intervalo';
  /** Faixa etária filtrada: as somas são só dela e o balanço (da escola toda) fica de fora. */
  faixaEtaria?: string | null;
  style?: StyleProp<ViewStyle>;
};

/** Card de balanço do período de aulas: ofertas − gastos (só deste período), as somas e a média por aula. */
export function ResumoPeriodo({
  totais,
  aulas,
  balanco,
  erroBalanco,
  onTentarDeNovo,
  onGastos,
  escopo = 'periodo',
  faixaEtaria = null,
  style,
}: ResumoPeriodoProps) {
  // Com faixa etária, as ofertas são só das turmas dela (os gastos são da escola toda).
  const ofertas = faixaEtaria ? totais.ofertas : (balanco?.ofertas ?? totais.ofertas);
  const gastos = balanco?.despesas ?? 0;
  const saldo = balanco?.saldo ?? 0;
  const valor = (v: number) => (balanco ? formatBRL(v) : '…');
  const doEscopo = escopo === 'periodo' ? 'do período' : 'no intervalo';
  return (
    <View style={[styles.card, style]}>
      <Text style={styles.label}>
        Ofertas {doEscopo}
        {faixaEtaria ? ` · ${faixaEtaria}` : ''}
      </Text>
      <Text style={styles.ofertas}>{formatBRL(ofertas)}</Text>
      <Text style={styles.caption}>
        {aulas > 0
          ? `${aulas} ${aulas === 1 ? 'aula lançada' : 'aulas lançadas'} · média de ${formatBRL(ofertas / aulas)} por aula`
          : escopo === 'periodo'
            ? 'Nenhuma aula lançada neste período'
            : 'Nenhuma aula lançada neste intervalo'}
      </Text>

      {faixaEtaria ? (
        <View style={styles.saldoRow}>
          <Text style={styles.nota}>
            Gastos e saldo são da escola toda: escolha “Todas as faixas” no filtro para vê-los.
          </Text>
        </View>
      ) : (
        <View style={styles.saldoRow}>
          <View style={styles.saldoItem} accessible accessibilityLabel={`Gastos ${doEscopo}: ${valor(gastos)}`}>
            <Text style={styles.label}>Gastos</Text>
            <Text style={styles.gastos}>{valor(-gastos)}</Text>
          </View>
          <View style={styles.saldoItem} accessible accessibilityLabel={`Saldo ${doEscopo}: ${valor(saldo)}`}>
            <Text style={styles.label}>Saldo (ofertas − gastos)</Text>
            <Text style={[styles.saldo, saldo < 0 && styles.gastos]}>{valor(saldo)}</Text>
          </View>
        </View>
      )}
      {erroBalanco ? (
        <View style={styles.erroRow}>
          <Text style={styles.erro}>{erroBalanco}</Text>
          {onTentarDeNovo ? (
            <Button compact onPress={onTentarDeNovo} textColor={colors.white}>
              Tentar de novo
            </Button>
          ) : null}
        </View>
      ) : null}
      <Button
        mode="contained"
        icon="receipt-text-outline"
        onPress={onGastos}
        buttonColor={colors.white}
        textColor={colors.primary}
        style={styles.botaoGastos}
        labelStyle={styles.botaoGastosLabel}
        accessibilityLabel={escopo === 'periodo' ? 'Abrir os gastos do período' : 'Abrir os gastos do intervalo'}
      >
        {escopo === 'periodo' ? 'Gastos do período' : 'Gastos do intervalo'}
      </Button>

      <View style={styles.grid}>
        {ITENS.map(({ chave, label }) => (
          <View
            key={chave}
            style={styles.item}
            accessible
            accessibilityLabel={`${label}: ${totais[chave]} ${doEscopo}, média de ${media(totais[chave], aulas)} por aula`}
          >
            <Text style={styles.valor}>{totais[chave]}</Text>
            <Text style={styles.itemLabel} numberOfLines={1}>
              {label}
            </Text>
            <Text style={styles.media}>≈ {media(totais[chave], aulas)}/aula</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderRadius: 24,
    backgroundColor: colors.primary,
  },
  label: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.navActive,
  },
  ofertas: {
    fontFamily: fonts.poppinsBold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.honeydew,
  },
  caption: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.navActive,
  },
  saldoRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lineOnPrimary,
  },
  saldoItem: {
    flex: 1,
  },
  nota: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.navActive,
  },
  gastos: {
    fontFamily: fonts.poppinsSemiBold,
    fontSize: 17,
    lineHeight: 24,
    color: colors.expense,
  },
  saldo: {
    fontFamily: fonts.poppinsSemiBold,
    fontSize: 17,
    lineHeight: 24,
    color: colors.honeydew,
  },
  erroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  erro: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.white,
  },
  botaoGastos: {
    alignSelf: 'stretch',
    marginTop: 12,
    borderRadius: 30,
  },
  botaoGastosLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  grid: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.lineOnPrimary,
  },
  item: {
    flex: 1,
    alignItems: 'center',
  },
  valor: {
    fontFamily: fonts.nunitoBold,
    fontSize: 20,
    lineHeight: 24,
    color: colors.white,
  },
  itemLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.navActive,
  },
  media: {
    marginTop: 1,
    fontFamily: fonts.interRegular,
    fontSize: 10,
    color: colors.navBackground,
  },
});
