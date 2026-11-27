import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import CheckIcon from '@assets/icons/check.svg';
import ExpenseIcon from '@assets/icons/expense.svg';
import IncomeIcon from '@assets/icons/income.svg';
import type { ResumoFinanceiro } from '@/data/mock';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';

type BalanceSummaryProps = {
  resumo: ResumoFinanceiro;
  /** Buscando o balanço no servidor pela primeira vez (mostra "…" em vez de R$ 0,00). */
  carregando?: boolean;
  /** Botão no canto da linha dos valores (o filtro de período da Home). Fica no fluxo, não sobreposto. */
  acao?: ReactNode;
};

function mensagemGastos(ofertas: number, gastos: number) {
  if (ofertas <= 0) return gastos > 0 ? 'Gastos sem ofertas no período, cuidado!' : 'Nenhum lançamento no período.';
  const percentual = Math.round((gastos / ofertas) * 100);
  if (percentual <= 30) return `${percentual}% dos gastos, parece bom.`;
  if (percentual <= 70) return `${percentual}% dos gastos, atenção.`;
  return `${percentual}% dos gastos, cuidado!`;
}

/**
 * Card de balanço do topo da Home: ofertas (verde, à esquerda) x gastos (vermelho, à direita).
 * A barra divide o espaço na proporção de cada valor — quem for maior ocupa mais — e a
 * porcentagem dos gastos sobre as ofertas fica abaixo dela, com o saldo.
 */
export function BalanceSummary({ resumo, carregando = false, acao }: BalanceSummaryProps) {
  const { ofertasTotais, gastos } = resumo;
  const saldo = Math.round((ofertasTotais - gastos) * 100) / 100;
  const valor = (v: number) => (carregando ? '…' : formatBRL(v));
  // Responsivo: a fonte dos valores cabe na largura medida da coluna (telas estreitas ou
  // valores grandes), igual para ofertas e gastos. Poppins ≈ 0,62 da fonte por caractere.
  const [larguraColuna, setLarguraColuna] = useState(0);
  const maiorTexto = Math.max(valor(ofertasTotais).length, valor(-gastos).length);
  const tamanho = larguraColuna > 0 ? Math.max(14, Math.min(24, Math.floor(larguraColuna / (maiorTexto * 0.62)))) : 24;
  const fonteValor = { fontSize: tamanho, lineHeight: Math.round(tamanho * 1.38) };

  // Proporção da barra: cada lado = sua parte em ofertas + gastos.
  const soma = Math.max(ofertasTotais, 0) + Math.max(gastos, 0);
  const parteOfertas = soma > 0 ? Math.max(ofertasTotais, 0) / soma : 0.5;
  const temOfertas = ofertasTotais > 0;
  const temGastos = gastos > 0;
  const vazio = carregando || soma === 0;

  return (
    <View>
      <View style={styles.row}>
        <View style={styles.column} onLayout={(e) => setLarguraColuna(e.nativeEvent.layout.width)}>
          <View style={styles.caption}>
            <View style={styles.incomeIconBox}>
              <IncomeIcon />
            </View>
            <Text style={styles.captionText} numberOfLines={1}>
              Ofertas totais
            </Text>
          </View>
          <Text style={[styles.incomeValue, fonteValor]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {valor(ofertasTotais)}
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.column}>
          <View style={styles.caption}>
            <ExpenseIcon />
            <Text style={styles.captionText} numberOfLines={1}>
              Gastos
            </Text>
          </View>
          <Text style={[styles.expenseValue, fonteValor]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {valor(-gastos)}
          </Text>
        </View>

        {acao ? <View style={styles.acao}>{acao}</View> : null}
      </View>

      <View
        style={styles.track}
        accessible
        accessibilityLabel={
          vazio
            ? 'Barra de balanço: sem valores no período'
            : `Barra de balanço: ofertas ${formatBRL(ofertasTotais)} e gastos ${formatBRL(gastos)}`
        }
      >
        {vazio ? (
          <View style={[styles.segmento, styles.vazio]}>
            <Text style={styles.textoVazio} numberOfLines={1}>
              {carregando ? 'Calculando…' : 'Sem ofertas nem gastos no período'}
            </Text>
          </View>
        ) : (
          <>
            {temOfertas ? (
              <View
                style={[
                  styles.segmento,
                  styles.ofertas,
                  { flexGrow: parteOfertas, flexBasis: 0 },
                  !temGastos && styles.inteiro,
                ]}
              >
                <Text style={styles.textoOfertas} numberOfLines={1}>
                  {formatBRL(ofertasTotais)}
                </Text>
              </View>
            ) : null}
            {temGastos ? (
              <View
                style={[
                  styles.segmento,
                  styles.gastos,
                  { flexGrow: 1 - parteOfertas, flexBasis: 0 },
                  !temOfertas && styles.inteiro,
                ]}
              >
                <Text style={styles.textoGastos} numberOfLines={1}>
                  {formatBRL(gastos)}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.status}>
        <CheckIcon />
        <Text style={styles.statusText}>
          {carregando ? 'Calculando o balanço…' : mensagemGastos(ofertasTotais, gastos)}
        </Text>
      </View>
      <Text
        style={styles.saldo}
        accessibilityLabel={carregando ? 'Saldo: calculando' : `Saldo (ofertas menos gastos): ${formatBRL(saldo)}`}
      >
        Saldo (ofertas − gastos):{' '}
        <Text style={[styles.saldoValor, saldo < 0 && styles.saldoNegativo]}>{valor(saldo)}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingLeft: 10,
  },
  // minWidth 0: a coluna encolhe (e o valor reduz a fonte) em telas estreitas.
  column: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 17,
  },
  incomeIconBox: {
    width: 12,
    height: 11,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionText: {
    flexShrink: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.white,
  },
  incomeValue: {
    fontFamily: fonts.poppinsBold,
    fontSize: 24,
    lineHeight: 33,
    color: colors.oferta,
  },
  expenseValue: {
    fontFamily: fonts.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 33,
    color: colors.gasto,
  },
  divider: {
    alignSelf: 'center',
    width: 1,
    height: 39,
    backgroundColor: colors.divider,
    opacity: 0.6,
  },
  acao: {
    marginTop: -6,
  },
  track: {
    flexDirection: 'row',
    height: 25,
    marginTop: 9,
    borderRadius: 13.5,
    backgroundColor: colors.darkGreen,
    overflow: 'hidden',
  },
  segmento: {
    minWidth: 72,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  inteiro: {
    flexGrow: 1,
  },
  ofertas: {
    alignItems: 'flex-start',
    backgroundColor: colors.oferta,
  },
  gastos: {
    alignItems: 'flex-end',
    backgroundColor: colors.gasto,
  },
  vazio: {
    flex: 1,
    alignItems: 'center',
  },
  textoOfertas: {
    fontFamily: fonts.poppinsMediumItalic,
    fontSize: 12,
    color: colors.darkGreen,
  },
  textoGastos: {
    fontFamily: fonts.poppinsMediumItalic,
    fontSize: 12,
    color: colors.white,
  },
  textoVazio: {
    fontFamily: fonts.poppinsRegular,
    fontSize: 12,
    color: colors.navActive,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 9,
    paddingLeft: 10,
  },
  statusText: {
    flexShrink: 1,
    fontFamily: fonts.poppinsRegular,
    fontSize: 15,
    color: colors.white,
  },
  saldo: {
    marginTop: 4,
    paddingLeft: 10,
    fontFamily: fonts.poppinsRegular,
    fontSize: 13,
    color: colors.navActive,
  },
  saldoValor: {
    fontFamily: fonts.poppinsSemiBold,
    color: colors.oferta,
  },
  saldoNegativo: {
    color: colors.gasto,
  },
});
