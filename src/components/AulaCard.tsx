import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text } from 'react-native-paper';

import { MetricRow, metricasDe } from '@/components/MetricRow';
import { StatusPill } from '@/components/StatusPill';
import {
  dataPorExtenso,
  diaDaSemana,
  diaDoMes,
  mesCurto,
  nomeDaAula,
  situacaoDaAula,
  somar,
  type Aula,
  type RelatorioTurma,
  type TurmaRelatorio,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';

export type LinhaAula = { turma: TurmaRelatorio; lancamento: RelatorioTurma | null };

type AulaCardProps = {
  aula: Aula;
  linhas: LinhaAula[];
  /** Período de aulas fechado: só consulta. */
  fechado: boolean;
  onAbrir: () => void;
  /** Só aparece em aula sem nenhum lançamento de período aberto. */
  onExcluir?: () => void;
  /** Mostra "Aula NN" + data + situação. Fica de fora quando a combo de aulas já mostra isso. */
  cabecalho?: boolean;
};

/** A aula escolhida no filtro "Por aula": cada turma e o Relatório Final (total do dia). */
export function AulaCard({ aula, linhas, fechado, onAbrir, onExcluir, cabecalho = true }: AulaCardProps) {
  const lancadas = linhas.filter((l): l is { turma: TurmaRelatorio; lancamento: RelatorioTurma } => !!l.lancamento);
  const situacao = situacaoDaAula(lancadas.length, linhas.length, aula.semAula);
  const totais = somar(lancadas.map((l) => l.lancamento));
  const pendente = situacao === 'pendente';
  const semAula = situacao === 'sem_aula';

  const pill =
    semAula ? (
      <StatusPill tone="muted" label="Sem aula" />
    ) : situacao === 'completo' ? (
      <StatusPill tone="ok" icon="check" label="Completa" />
    ) : situacao === 'parcial' ? (
      <StatusPill tone="info" label={`${lancadas.length}/${linhas.length} turmas`} />
    ) : fechado ? (
      <StatusPill tone="muted" label="Sem lançamento" />
    ) : (
      <StatusPill tone="warn" label="Pendente" />
    );

  return (
    <View style={styles.card}>
      {cabecalho ? (
        <View style={styles.header}>
          <View style={[styles.dateBox, pendente && styles.dateBoxPendente]}>
            <Text style={styles.day}>{aula.data ? diaDoMes(aula.data) : '—'}</Text>
            <Text style={styles.month}>{aula.data ? mesCurto(aula.data) : 'data'}</Text>
          </View>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {nomeDaAula(aula)}
              </Text>
              {pill}
            </View>
            <Text style={styles.summary} numberOfLines={1}>
              {aula.data ? `${diaDaSemana(aula.data)}, ${dataPorExtenso(aula.data)}` : 'Sem data: escolha no lançamento'}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.body, !cabecalho && styles.bodySemCabecalho]}>
        {semAula ? (
          <View style={styles.semAula} accessible accessibilityLabel={`Não houve aula. Motivo: ${aula.observacao ?? ''}`}>
            <View style={styles.semAulaHeader}>
              <Icon source="calendar-remove-outline" size={20} color={colors.expense} />
              <Text style={styles.semAulaTitulo}>Não houve aula neste dia</Text>
            </View>
            <Text style={styles.semAulaRotulo}>Observação (motivo)</Text>
            <Text style={styles.semAulaTexto}>{aula.observacao}</Text>
          </View>
        ) : linhas.length === 0 ? (
          <Text style={styles.vazio}>Nenhuma turma nesta aula.</Text>
        ) : (
          linhas.map(({ turma, lancamento }) => (
            <View key={turma.id} style={styles.linha}>
              <View style={styles.linhaHeader}>
                <Text style={styles.turma} numberOfLines={1}>
                  {turma.nome}
                </Text>
                <Text style={lancamento ? styles.oferta : styles.naoLancada}>
                  {lancamento ? formatBRL(lancamento.ofertas) : 'Não lançada'}
                </Text>
              </View>
              {lancamento ? <MetricRow valores={metricasDe(lancamento)} /> : null}
            </View>
          ))
        )}

        {semAula ? null : (
          // Em destaque (azul-marinho) para não se confundir com as linhas das turmas.
          <View style={styles.totalLinha}>
            <View style={styles.linhaHeader}>
              <Icon source="clipboard-text-outline" size={18} color={colors.navActive} />
              <Text style={styles.totalTitulo} accessibilityRole="header">
                Relatório final (total do dia)
              </Text>
              <Text style={styles.totalOferta}>{formatBRL(totais.ofertas)}</Text>
            </View>
            <MetricRow valores={metricasDe(totais)} destaque sobreEscuro />
          </View>
        )}

        {fechado ? (
          <View style={styles.locked}>
            <Icon source="lock-outline" size={16} color={colors.subtext} />
            <Text style={styles.lockedText}>Período fechado — somente consulta.</Text>
          </View>
        ) : (
          <Button
            mode={pendente ? 'contained' : 'outlined'}
            icon={pendente ? 'plus' : 'pencil-outline'}
            onPress={onAbrir}
            buttonColor={pendente ? colors.primary : undefined}
            textColor={pendente ? colors.white : colors.primary}
            style={styles.editButton}
            labelStyle={styles.editLabel}
          >
            {pendente ? 'Lançar dados da aula' : semAula ? 'Ver ou desfazer' : 'Editar lançamento'}
          </Button>
        )}
        {fechado && !pendente && !semAula ? (
          <Button mode="text" icon="eye-outline" onPress={onAbrir} textColor={colors.primary} labelStyle={styles.textLabel}>
            Ver chamada e detalhes
          </Button>
        ) : null}
        {onExcluir && pendente && !fechado ? (
          <Button
            mode="text"
            icon="trash-can-outline"
            onPress={onExcluir}
            textColor={colors.expense}
            labelStyle={styles.textLabel}
          >
            Excluir aula
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  dateBox: {
    width: 46,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.navActive,
  },
  dateBoxPendente: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inputBackground,
  },
  day: {
    fontFamily: fonts.nunitoBold,
    fontSize: 19,
    lineHeight: 22,
    color: colors.primary,
  },
  month: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.primary,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flexShrink: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 17,
    color: colors.black,
  },
  summary: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  body: {
    gap: 12,
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 2,
  },
  bodySemCabecalho: {
    paddingTop: 14,
  },
  vazio: {
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
  linha: {
    gap: 6,
  },
  linhaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  turma: {
    flex: 1,
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 15,
    color: colors.black,
  },
  oferta: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.presence,
  },
  naoLancada: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.expense,
  },
  totalLinha: {
    gap: 8,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  totalTitulo: {
    flex: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    color: colors.white,
  },
  totalOferta: {
    fontFamily: fonts.interSemiBold,
    fontSize: 14,
    color: colors.oferta,
  },
  semAula: {
    gap: 6,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.expense,
  },
  semAulaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  semAulaTitulo: {
    flex: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    color: colors.black,
  },
  semAulaRotulo: {
    fontFamily: fonts.interMedium,
    fontSize: 12,
    color: colors.subtext,
  },
  semAulaTexto: {
    fontFamily: fonts.interRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  editButton: {
    alignSelf: 'center',
    borderRadius: 30,
    borderColor: colors.primary,
  },
  editLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  textLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lockedText: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
});
