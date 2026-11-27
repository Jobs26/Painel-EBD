import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, Text } from 'react-native-paper';

import FilterIcon from '@assets/icons/filter-square.svg';
import FilterLightIcon from '@assets/icons/filter-square-light.svg';
import { BalanceSummary } from '@/components/BalanceSummary';
import { FilterChips, type ChipOption } from '@/components/FilterChips';
import { FilterMenu, useFiltroDeFaixaEtaria, useFiltroDePeriodo } from '@/components/FilterMenu';
import { NIVEIS, nivelDaPresenca, PresencaTurmaCard, type NivelPresenca } from '@/components/PresencaTurmaCard';
import { useAuth } from '@/data/AuthContext';
import { useEscola } from '@/data/EscolaContext';
import { useConsulta } from '@/data/useConsulta';
import { colors, fonts } from '@/theme';

type Ordem = 'nome' | 'maior' | 'menor';

const ORDENS: ChipOption<Ordem>[] = [
  { value: 'nome', label: 'A–Z' },
  { value: 'maior', label: 'Maior presença' },
  { value: 'menor', label: 'Menor presença' },
];

/** Colunas da grade de turmas pela largura da tela (celular 1, tablet 2, navegador 3). */
const colunasPara = (largura: number) => (largura >= 1024 ? 3 : largura >= 640 ? 2 : 1);

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const colunas = colunasPara(width);
  const { usuario } = useAuth();
  const { turmas, faixas, carregandoCadastros, consultarBalanco, consultarPresenca } = useEscola();
  const primeiroNome = usuario?.nome.split(' ')[0] ?? '';

  // Os dois filtros são independentes e começam no PERÍODO DE AULAS atual (os cadastrados na
  // tela de Relatórios). "Faixa de datas…" abre o calendário de data inicial e final.
  const filtroBalanco = useFiltroDePeriodo();
  const filtroPresenca = useFiltroDePeriodo();
  const filtroFaixa = useFiltroDeFaixaEtaria();
  const [ordem, setOrdem] = useState<Ordem>('nome');

  // Turmas desativadas (soft delete) não entram no relatório.
  const turmasRelatorio = turmas.filter((t) => t.ativa && filtroFaixa.inclui(t));
  const nomeDaFaixa = useMemo(() => new Map(faixas.map((f) => [f.id, f.nome])), [faixas]);

  // Balanço (ofertas − gastos) do período, calculado no servidor (GET /financial/balance).
  const intervaloBalanco = filtroBalanco.intervalo;
  const balanco = useConsulta(`${intervaloBalanco.inicio}:${intervaloBalanco.fim}`, () =>
    consultarBalanco({ intervalo: intervaloBalanco }),
  );

  // Presença = presentes ÷ matriculados das aulas lançadas no período, por turma (servidor).
  const intervaloPresenca = filtroPresenca.intervalo;
  const presenca = useConsulta(`${intervaloPresenca.inicio}:${intervaloPresenca.fim}`, () =>
    consultarPresenca(intervaloPresenca),
  );
  const porTurma = new Map((presenca.dado ?? []).map((p) => [p.turmaId, p]));
  const percentualDa = (turmaId: string) => {
    const p = porTurma.get(turmaId);
    return p && p.matriculados > 0 ? (p.presentes / p.matriculados) * 100 : null;
  };

  const geral = turmasRelatorio.reduce(
    (soma, t) => {
      const p = porTurma.get(t.id);
      return p ? { presentes: soma.presentes + p.presentes, matriculados: soma.matriculados + p.matriculados } : soma;
    },
    { presentes: 0, matriculados: 0 },
  );
  const percentualGeral = geral.matriculados > 0 ? Math.round((geral.presentes / geral.matriculados) * 100) : null;
  const nivelGeral = percentualGeral === null ? null : NIVEIS[nivelDaPresenca(percentualGeral)];

  // Quantas turmas em cada nível (as sem aula lançada ficam de fora).
  const contagem: Record<NivelPresenca, number> = { boa: 0, regular: 0, baixa: 0 };
  for (const t of turmasRelatorio) {
    const pct = percentualDa(t.id);
    if (pct !== null) contagem[nivelDaPresenca(Math.round(pct))] += 1;
  }

  // Sem dado vai sempre para o fim, nas duas ordens por presença.
  const ordenadas = [...turmasRelatorio].sort((a, b) => {
    if (ordem === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
    const pa = percentualDa(a.id);
    const pb = percentualDa(b.id);
    if (pa === null && pb === null) return a.nome.localeCompare(b.nome, 'pt-BR');
    if (pa === null) return 1;
    if (pb === null) return -1;
    return ordem === 'maior' ? pb - pa : pa - pb;
  });

  // Cada card ocupa 1/colunas da linha; o respiro entre eles vem do padding do item.
  const larguraItem = `${100 / colunas}%` as const;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) + 14 }]}>
        <View style={styles.pagina}>
          <Text style={styles.greeting}>Olá, Bem-vindo {primeiroNome}</Text>
          <Text style={styles.periodo}>
            Balanço · {filtroBalanco.rotulo} · {filtroBalanco.descricao}
          </Text>
          <View style={styles.summary}>
            <BalanceSummary
              resumo={{ ofertasTotais: balanco.dado?.ofertas ?? 0, gastos: balanco.dado?.despesas ?? 0 }}
              carregando={!balanco.dado}
              acao={
                <FilterMenu Icon={FilterLightIcon} label="Filtrar balanço por período" secoes={[filtroBalanco.secao()]} />
              }
            />
          </View>
          {balanco.erro ? (
            <View style={styles.erroLinha}>
              <Text style={styles.erroTexto}>{balanco.erro}</Text>
              <Button compact onPress={balanco.tentarDeNovo} textColor={colors.white}>
                Tentar de novo
              </Button>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.sheetContent}>
          <View style={styles.pagina}>
            <View style={styles.sectionHeader}>
              <View style={styles.flex}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Relatório de presença
                </Text>
                <Text style={styles.filterInfo} numberOfLines={2}>
                  {filtroPresenca.rotulo} · {filtroPresenca.descricao}
                  {filtroFaixa.nome ? ` · ${filtroFaixa.nome}` : ''}
                </Text>
              </View>
              <FilterMenu
                Icon={FilterIcon}
                label="Filtrar presença por período e faixa etária"
                secoes={[filtroPresenca.secao('Período'), filtroFaixa.secao()]}
              />
            </View>

            {presenca.erro ? (
              <View style={styles.erroLinha}>
                <Text style={[styles.erroTexto, styles.erroEscuro]}>{presenca.erro}</Text>
                <Button compact onPress={presenca.tentarDeNovo} textColor={colors.primary}>
                  Tentar de novo
                </Button>
              </View>
            ) : null}

            {turmasRelatorio.length === 0 ? (
              <View style={styles.vazio}>
                <Icon source="google-classroom" size={34} color={colors.subtext} />
                <Text style={styles.empty}>
                  {carregandoCadastros
                    ? 'Carregando turmas…'
                    : filtroFaixa.todas
                      ? 'Nenhuma turma ativa. Cadastre na aba Turmas.'
                      : 'Nenhuma turma ativa nesta faixa etária.'}
                </Text>
              </View>
            ) : (
              <>
                {/* Presença geral: % em destaque, barra e quantas turmas em cada nível. */}
                <View
                  style={styles.geralCard}
                  accessible
                  accessibilityLabel={
                    percentualGeral === null
                      ? 'Presença geral: sem aula lançada no período'
                      : `Presença geral: ${percentualGeral}%, ${geral.presentes} presenças de ${geral.matriculados} matriculados. ${contagem.boa} turmas com presença boa, ${contagem.regular} regular e ${contagem.baixa} baixa`
                  }
                >
                  <View style={styles.geralTopo}>
                    <View style={styles.flex}>
                      <Text style={styles.geralRotulo}>Presença geral</Text>
                      <Text style={styles.geralValor}>{percentualGeral === null ? '—' : `${percentualGeral}%`}</Text>
                      <Text style={styles.geralCaption}>
                        {percentualGeral === null
                          ? 'Sem aula lançada no período'
                          : `${geral.presentes} de ${geral.matriculados} presenças · ${turmasRelatorio.length} ${turmasRelatorio.length === 1 ? 'turma' : 'turmas'}`}
                      </Text>
                    </View>
                    {nivelGeral ? (
                      <View style={[styles.geralNivel, { backgroundColor: nivelGeral.fundo }]}>
                        <Text style={[styles.geralNivelTexto, { color: colors.textPrimary }]}>{nivelGeral.label}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.geralTrilha}>
                    {percentualGeral ? (
                      <View
                        style={[
                          styles.geralBarra,
                          { width: `${percentualGeral}%`, backgroundColor: nivelGeral?.cor ?? colors.presence },
                        ]}
                      />
                    ) : null}
                  </View>
                  <View style={styles.legenda}>
                    {(Object.keys(NIVEIS) as NivelPresenca[]).map((n) => (
                      <View key={n} style={styles.legendaItem}>
                        <View style={[styles.legendaPonto, { backgroundColor: NIVEIS[n].cor }]} />
                        <Text style={styles.legendaTexto}>
                          <Text style={styles.legendaNumero}>{contagem[n]}</Text> {NIVEIS[n].label.toLowerCase()} (
                          {NIVEIS[n].faixa})
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.turmasHeader}>
                  <Text style={styles.turmasTitulo}>Por turma</Text>
                  <FilterChips
                    options={ORDENS}
                    value={ordem}
                    onChange={setOrdem}
                    accessibilityLabel="Ordenar turmas"
                    style={styles.ordem}
                  />
                </View>

                <View style={styles.grade}>
                  {ordenadas.map((turma) => {
                    const p = porTurma.get(turma.id);
                    return (
                      <View key={turma.id} style={[styles.gradeItem, { width: larguraItem }]}>
                        <PresencaTurmaCard
                          nome={turma.nome}
                          faixa={nomeDaFaixa.get(turma.faixaEtariaId) ?? null}
                          presentes={p ? p.presentes : null}
                          matriculados={p ? p.matriculados : null}
                          style={styles.flex}
                        />
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>

      {filtroBalanco.dialogo}
      {filtroPresenca.dialogo}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  flex: {
    flex: 1,
  },
  // Largura máxima no tablet/navegador: o conteúdo fica centralizado.
  pagina: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  header: {
    paddingHorizontal: 27,
    paddingBottom: 46,
  },
  greeting: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 24,
    lineHeight: 28,
    color: colors.white,
  },
  periodo: {
    marginTop: 2,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.navActive,
  },
  summary: {
    marginTop: 14,
    marginLeft: 2,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 70,
    borderTopRightRadius: 70,
    overflow: 'hidden',
  },
  sheetContent: {
    paddingTop: 36,
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 6,
  },
  sectionTitle: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 20,
    color: colors.black,
  },
  filterInfo: {
    marginTop: 2,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  geralCard: {
    gap: 10,
    marginTop: 16,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  geralTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  geralRotulo: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.subtext,
  },
  geralValor: {
    fontFamily: fonts.poppinsBold,
    fontSize: 32,
    lineHeight: 40,
    color: colors.primary,
  },
  geralCaption: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  geralNivel: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  geralNivelTexto: {
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
  },
  geralTrilha: {
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.fieldDisabled,
    overflow: 'hidden',
  },
  geralBarra: {
    height: '100%',
    borderRadius: 6,
  },
  legenda: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
  },
  legendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendaPonto: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendaTexto: {
    fontFamily: fonts.interRegular,
    fontSize: 11,
    color: colors.subtext,
  },
  legendaNumero: {
    fontFamily: fonts.interSemiBold,
    color: colors.textPrimary,
  },
  turmasHeader: {
    gap: 8,
    marginTop: 22,
  },
  turmasTitulo: {
    paddingHorizontal: 6,
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 17,
    color: colors.black,
  },
  ordem: {
    flexGrow: 0,
  },
  grade: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 6,
    marginHorizontal: -6,
  },
  gradeItem: {
    padding: 6,
  },
  vazio: {
    alignItems: 'center',
    gap: 8,
    marginTop: 32,
  },
  empty: {
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.subtext,
  },
  erroLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  erroTexto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.white,
  },
  erroEscuro: {
    color: colors.expense,
  },
});
