import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, IconButton, Snackbar, Text } from 'react-native-paper';

import FilterIcon from '@assets/icons/filter-square.svg';
import { FaixaDeDatasDialog } from '@/components/FaixaDeDatasDialog';
import { sairDoFormulario } from '@/components/FormScreen';
import { FilterMenu } from '@/components/FilterMenu';
import { GastoCard } from '@/components/GastoCard';
import { StatusPeriodo } from '@/components/PeriodoCard';
import { useEscola } from '@/data/EscolaContext';
import { totalGastos, type FiltroGastos } from '@/data/gastos';
import {
  datasDoPeriodo,
  descricaoDoIntervalo,
  hojeIso,
  parseIsoDate,
  periodoAtual,
  situacaoDoPeriodo,
  type Intervalo,
} from '@/data/relatorio';
import { useConsulta } from '@/data/useConsulta';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';

const FAIXA = 'faixa';

/**
 * Relatórios → Gastos (regras em `src/data/gastos.ts`): os gastos do PERÍODO DE AULAS escolhido
 * (ou de uma faixa de datas), o total e o botão "Lançar gasto". Gasto de período fechado = só
 * consulta.
 */
export default function GastosScreen() {
  const insets = useSafeAreaInsets();
  // `periodo` = id do período de aulas; `inicio` + `fim` = intervalo do filtro dos Relatórios.
  const params = useLocalSearchParams<{ periodo?: string; inicio?: string; fim?: string }>();
  const { periodos, buscarGastos, aviso, limparAviso } = useEscola();

  const [periodoId, setPeriodoId] = useState<string | null>(
    typeof params.periodo === 'string' ? params.periodo : null,
  );
  const [faixa, setFaixa] = useState<Intervalo | null>(() =>
    typeof params.inicio === 'string' &&
    typeof params.fim === 'string' &&
    parseIsoDate(params.inicio) &&
    parseIsoDate(params.fim) &&
    params.inicio <= params.fim
      ? { inicio: params.inicio, fim: params.fim }
      : null,
  );
  const [pedindoFaixa, setPedindoFaixa] = useState(false);

  const periodo = periodos.find((p) => p.id === periodoId) ?? periodoAtual(periodos);
  // Sem período cadastrado: os gastos do mês atual (faixa) até cadastrar um.
  const faixaEfetiva = faixa ?? (periodo ? null : { inicio: `${hojeIso().slice(0, 8)}01`, fim: hojeIso() });
  const filtro: FiltroGastos = faixaEfetiva ? { intervalo: faixaEfetiva } : { periodoId: periodo!.id };
  const chave = faixaEfetiva ? `f:${faixaEfetiva.inicio}:${faixaEfetiva.fim}` : `p:${periodo?.id}`;

  // GET /expenses?lesson_period_id= | ?start_date=&end_date=
  const consulta = useConsulta(chave, () => buscarGastos(filtro));
  const gastos = consulta.dado ?? [];
  const total = totalGastos(gastos);
  const statusPorId = new Map(periodos.map((p) => [p.id, p.status]));
  const porPeriodo = !faixaEfetiva && !!periodo;
  const fechadoPeriodo = porPeriodo && periodo?.status === 'fechado';
  const futuroPeriodo = porPeriodo && !!periodo && situacaoDoPeriodo(periodo) === 'futuro';

  const lancarGasto = () => {
    // Período em andamento (ou faixa): hoje. Período encerrado: o último dia dele.
    const data = porPeriodo && periodo && periodo.fim < hojeIso() ? periodo.fim : hojeIso();
    router.push({ pathname: '/relatorios/gastos/novo', params: { data } });
  };

  const opcoes = [
    ...periodos.map((p) => ({
      value: p.id,
      label: `${p.nome}${p.status === 'fechado' ? ' (fechado)' : ''}`,
    })),
    { value: FAIXA, label: faixa ? `Faixa: ${descricaoDoIntervalo(faixa)}` : 'Faixa de datas…' },
  ];

  const descricao = faixaEfetiva
    ? `Faixa de datas · ${descricaoDoIntervalo(faixaEfetiva)}`
    : periodo
      ? `${periodo.nome} · ${datasDoPeriodo(periodo)}`
      : '';

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <IconButton
          icon="arrow-left"
          size={24}
          iconColor={colors.black}
          onPress={() => sairDoFormulario('/relatorios')}
          accessibilityLabel="Voltar"
          style={styles.back}
        />
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            Gastos
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {descricao}
          </Text>
        </View>
        <FilterMenu
          Icon={FilterIcon}
          label="Filtrar gastos por período de aulas ou faixa de datas"
          secoes={[
            {
              options: opcoes,
              value: faixa ? FAIXA : (periodo?.id ?? ''),
              onChange: (v) => {
                if (v === FAIXA) {
                  setPedindoFaixa(true);
                  return;
                }
                setFaixa(null);
                setPeriodoId(v);
              },
            },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.resumo}>
          <View style={styles.flex}>
            <Text style={styles.resumoLabel}>
              {porPeriodo ? 'Total do período' : 'Total na faixa de datas'} · {gastos.length}{' '}
              {gastos.length === 1 ? 'gasto' : 'gastos'}
            </Text>
            <Text style={styles.total}>{consulta.dado ? formatBRL(-total) : '…'}</Text>
          </View>
          {porPeriodo && periodo ? <StatusPeriodo periodo={periodo} /> : null}
        </View>

        {!periodo ? (
          <View style={styles.lockRow}>
            <Icon source="calendar-alert" size={16} color={colors.subtext} />
            <Text style={styles.lockText}>
              Cadastre um período de aulas na tela de Relatórios para lançar gastos.
            </Text>
          </View>
        ) : fechadoPeriodo ? (
          <View style={styles.lockRow}>
            <Icon source="lock-outline" size={16} color={colors.subtext} />
            <Text style={styles.lockText}>Período fechado — gastos somente para consulta.</Text>
          </View>
        ) : futuroPeriodo ? (
          <View style={styles.lockRow}>
            <Icon source="calendar-clock" size={16} color={colors.subtext} />
            <Text style={styles.lockText}>Este período ainda não começou: os gastos entram a partir da data inicial.</Text>
          </View>
        ) : (
          <Button
            mode="contained"
            icon="plus"
            onPress={lancarGasto}
            buttonColor={colors.primary}
            textColor={colors.white}
            style={styles.botao}
            labelStyle={styles.botaoLabel}
          >
            Lançar gasto
          </Button>
        )}

        {consulta.erro ? (
          <View style={styles.empty}>
            <Icon source="cloud-alert-outline" size={32} color={colors.subtext} />
            <Text style={styles.emptyText}>{consulta.erro}</Text>
            <Button onPress={consulta.tentarDeNovo} textColor={colors.primary}>
              Tentar de novo
            </Button>
          </View>
        ) : !consulta.dado ? (
          <ActivityIndicator color={colors.primary} style={styles.loading} accessibilityLabel="Carregando gastos" />
        ) : gastos.length === 0 ? (
          <View style={styles.empty}>
            <Icon source="receipt-text-outline" size={32} color={colors.subtext} />
            <Text style={styles.emptyText}>
              {porPeriodo ? 'Nenhum gasto lançado neste período.' : 'Nenhum gasto nesta faixa de datas.'}
            </Text>
          </View>
        ) : (
          <View style={styles.lista}>
            {gastos.map((g) => {
              const travado = statusPorId.get(g.periodoId) === 'fechado';
              return (
                <GastoCard
                  key={g.id}
                  gasto={g}
                  travado={travado}
                  onPress={travado ? undefined : () => router.push(`/relatorios/gastos/${g.id}`)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      {pedindoFaixa ? (
        <FaixaDeDatasDialog
          inicial={faixaEfetiva ?? (periodo ? { inicio: periodo.inicio, fim: periodo.fim } : { inicio: hojeIso(), fim: hojeIso() })}
          onDismiss={() => setPedindoFaixa(false)}
          onConfirmar={(f) => {
            setPedindoFaixa(false);
            setFaixa(f);
          }}
        />
      ) : null}

      <Snackbar
        key={aviso?.id}
        visible={aviso?.area === 'gastos'}
        onDismiss={limparAviso}
        duration={3000}
        style={styles.snackbar}
      >
        {aviso?.area === 'gastos' ? aviso.mensagem : ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 24,
    paddingBottom: 8,
  },
  back: {
    margin: 0,
  },
  title: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.black,
  },
  subtitle: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
  content: {
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  resumo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  resumoLabel: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  total: {
    fontFamily: fonts.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.expense,
  },
  botao: {
    alignSelf: 'center',
    borderRadius: 30,
  },
  botaoLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lockText: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  loading: {
    marginTop: 24,
  },
  empty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptyText: {
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.subtext,
  },
  lista: {
    gap: 12,
  },
  snackbar: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
});
