import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { totalDe, type Lancamento } from '@/data/relatorio';
import { colors, fonts } from '@/theme';

export type Metricas = {
  matriculados: number | null;
  presentes: number | null;
  visitantes: number | null;
  total: number | null;
  biblias: number | null;
  revistas: number | null;
};

export const metricasDe = (l: Lancamento): Metricas => ({
  matriculados: l.matriculados,
  presentes: l.presentes,
  visitantes: l.visitantes,
  total: totalDe(l),
  biblias: l.biblias,
  revistas: l.revistas,
});

const COLUNAS: { chave: keyof Metricas; curto: string; nome: string }[] = [
  { chave: 'matriculados', curto: 'Matric.', nome: 'Matriculados' },
  { chave: 'presentes', curto: 'Pres.', nome: 'Presentes' },
  { chave: 'visitantes', curto: 'Visit.', nome: 'Visitantes' },
  { chave: 'total', curto: 'Total', nome: 'Total' },
  { chave: 'biblias', curto: 'Bíblias', nome: 'Bíblias' },
  { chave: 'revistas', curto: 'Revistas', nome: 'Revistas' },
];

/**
 * Os 6 números de um lançamento lado a lado (matriculados, presentes, visitantes,
 * total, bíblias e revistas). O "Total" (presentes + visitantes) fica destacado.
 */
export function MetricRow({
  valores,
  destaque = false,
  sobreEscuro = false,
}: {
  valores: Metricas;
  destaque?: boolean;
  /** Sobre o fundo azul-marinho (Relatório final do dia): células translúcidas e texto claro. */
  sobreEscuro?: boolean;
}) {
  return (
    <View style={styles.row}>
      {COLUNAS.map(({ chave, curto, nome }) => {
        const valor = valores[chave];
        const total = chave === 'total';
        return (
          <View
            key={chave}
            style={[
              styles.cell,
              total && styles.totalCell,
              sobreEscuro && styles.cellEscura,
              sobreEscuro && total && styles.totalCellEscura,
            ]}
            accessible
            accessibilityLabel={`${nome}: ${valor ?? 'não lançado'}`}
          >
            <Text style={[styles.label, sobreEscuro && !total && styles.labelEscura]} numberOfLines={1}>
              {curto}
            </Text>
            <Text style={[styles.value, destaque && styles.valueStrong, sobreEscuro && !total && styles.valueEscura]}>
              {valor ?? '—'}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  totalCell: {
    backgroundColor: colors.navActive,
  },
  label: {
    fontFamily: fonts.interRegular,
    fontSize: 10,
    color: colors.subtext,
  },
  value: {
    marginTop: 1,
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 16,
    color: colors.black,
  },
  valueStrong: {
    fontFamily: fonts.nunitoBold,
    color: colors.primary,
  },
  cellEscura: {
    backgroundColor: colors.lineOnPrimary,
  },
  totalCellEscura: {
    backgroundColor: colors.navActive,
  },
  labelEscura: {
    color: colors.navActive,
  },
  valueEscura: {
    color: colors.white,
  },
});
