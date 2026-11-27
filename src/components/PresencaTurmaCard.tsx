import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from 'react-native-paper';

import TrainingClassIcon from '@assets/icons/training-class.svg';
import { colors, fonts } from '@/theme';

export type NivelPresenca = 'boa' | 'regular' | 'baixa';

/** Boa ≥ 75%, regular 50–74%, baixa < 50%. */
export const nivelDaPresenca = (percentual: number): NivelPresenca =>
  percentual >= 75 ? 'boa' : percentual >= 50 ? 'regular' : 'baixa';

export const NIVEIS: Record<NivelPresenca, { label: string; cor: string; fundo: string; faixa: string }> = {
  boa: { label: 'Boa', cor: colors.presence, fundo: colors.presenceSoft, faixa: '75% ou mais' },
  regular: { label: 'Regular', cor: colors.atencao, fundo: colors.atencaoSoft, faixa: '50% a 74%' },
  baixa: { label: 'Baixa', cor: colors.expense, fundo: colors.expenseSoft, faixa: 'abaixo de 50%' },
};

type PresencaTurmaCardProps = {
  nome: string;
  /** Faixa etária da turma (linha de apoio). */
  faixa?: string | null;
  /** Presentes e matriculados somados nas aulas do filtro (null = nenhuma aula lançada). */
  presentes: number | null;
  matriculados: number | null;
  style?: StyleProp<ViewStyle>;
};

/** Card de presença de UMA turma na Home: nome, faixa, % em destaque com o nível e a barra. */
export function PresencaTurmaCard({ nome, faixa, presentes, matriculados, style }: PresencaTurmaCardProps) {
  const temDados = presentes !== null && matriculados !== null && matriculados > 0;
  const valor = temDados ? Math.min(Math.max(Math.round((presentes / matriculados) * 100), 0), 100) : null;
  const nivel = valor === null ? null : NIVEIS[nivelDaPresenca(valor)];

  return (
    <View
      style={[styles.card, style]}
      accessible
      accessibilityLabel={
        valor === null
          ? `${nome}${faixa ? `, ${faixa}` : ''}: sem aula lançada no período`
          : `${nome}${faixa ? `, ${faixa}` : ''}: ${valor}% de presença, ${nivel!.label.toLowerCase()}. ${presentes} presenças de ${matriculados} matriculados`
      }
    >
      <View style={styles.topo}>
        <View style={styles.icone}>
          <TrainingClassIcon width={20} height={21} />
        </View>
        <View style={styles.textos}>
          <Text style={styles.nome} numberOfLines={2}>
            {nome}
          </Text>
          {faixa ? (
            <Text style={styles.faixa} numberOfLines={1}>
              {faixa}
            </Text>
          ) : null}
        </View>
        <View style={styles.valorBloco}>
          <Text style={[styles.valor, valor === null && styles.valorVazio]}>
            {valor === null ? '—' : `${valor}%`}
          </Text>
          {nivel ? (
            <View style={[styles.pilula, { backgroundColor: nivel.fundo }]}>
              <View style={[styles.ponto, { backgroundColor: nivel.cor }]} />
              <Text style={styles.pilulaTexto}>{nivel.label}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.trilha}>
        {valor ? <View style={[styles.barra, { width: `${valor}%`, backgroundColor: nivel!.cor }]} /> : null}
      </View>
      <Text style={styles.rodape}>
        {valor === null ? 'Sem aula lançada no período' : `${presentes} de ${matriculados} presenças`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 22,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icone: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navActive,
  },
  textos: {
    flex: 1,
    minWidth: 0,
  },
  nome: {
    fontFamily: fonts.interSemiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.black,
  },
  faixa: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  valorBloco: {
    alignItems: 'flex-end',
    gap: 4,
  },
  valor: {
    fontFamily: fonts.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.primary,
  },
  valorVazio: {
    color: colors.subtext,
  },
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  ponto: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  pilulaTexto: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.textPrimary,
  },
  trilha: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.fieldDisabled,
    overflow: 'hidden',
  },
  barra: {
    height: '100%',
    borderRadius: 5,
  },
  rodape: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
});
