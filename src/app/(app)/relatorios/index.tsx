import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, Snackbar, Text } from 'react-native-paper';

import FilterIcon from '@assets/icons/filter-square.svg';
import { AulaCard } from '@/components/AulaCard';
import { AulaSelector, type OpcaoAula } from '@/components/AulaSelector';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FilterChips, type ChipOption } from '@/components/FilterChips';
import { FilterMenu, useFiltroDeFaixaEtaria, useFiltroDePeriodo } from '@/components/FilterMenu';
import { PeriodoCard } from '@/components/PeriodoCard';
import { PeriodoDialog } from '@/components/PeriodoDialog';
import { ResumoPeriodo } from '@/components/ResumoPeriodo';
import { TurmaPeriodoCard } from '@/components/TurmaPeriodoCard';
import { useEscola } from '@/data/EscolaContext';
import {
  aulaLancada,
  aulasDoPeriodo,
  dataNumerica,
  dataPorExtenso,
  descricaoDoIntervalo,
  nomeDaAula,
  situacaoDaAula,
  situacaoDoPeriodo,
  somar,
  turmasDaAula,
  type Aula,
} from '@/data/relatorio';
import { useConsulta } from '@/data/useConsulta';
import { colors, fonts } from '@/theme';

type Visao = 'aulas' | 'turmas';

const VISOES: ChipOption<Visao>[] = [
  { value: 'aulas', label: 'Por aula' },
  { value: 'turmas', label: 'Por turma' },
];

type Confirmacao = { tipo: 'fechar' } | { tipo: 'reabrir' } | { tipo: 'excluir'; aula: Aula } | null;

/** A partir desta largura (tablet, navegador) os cards ficam lado a lado. */
const LARGURA_DUAS_COLUNAS = 840;

/**
 * Relatórios da EBD (regras em `src/data/relatorio.ts` e `src/data/gastos.ts`).
 *
 * O FILTRO é o mesmo da Home (período + faixa etária):
 * - "Período: <nome>" (padrão = o atual) = GESTÃO do período de aulas: seletor com status,
 *   fechar/reabrir, editar (inclusive a quantidade de aulas) e "Novo período". As aulas nascem
 *   com o período (Aula 01..N, sem data); a combo começa na próxima aula a lançar;
 * - dia, semana, mês, ano ou faixa de datas = CONSULTA das aulas dessas datas (de qualquer
 *   período), sem criar aulas nem fechar;
 * - faixa etária = só as turmas dela nas aulas, nas somas e na visão por turma (o balanço de
 *   gastos é da escola toda e some com a faixa).
 * Abaixo: card de balanço (ofertas − gastos do servidor), "Por aula" (cada turma + o Relatório
 * Final do Dia) e "Por turma". Período fechado = só consulta.
 */
export default function RelatoriosScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const largo = width >= LARGURA_DUAS_COLUNAS;
  const {
    turmas,
    periodos,
    aulas,
    relatorios,
    carregandoRelatorio,
    erroRelatorio,
    recarregarCadastros,
    definirStatusPeriodo,
    excluirAula,
    consultarBalanco,
    aviso,
    avisar,
    limparAviso,
  } = useEscola();

  const filtro = useFiltroDePeriodo();
  const filtroFaixa = useFiltroDeFaixaEtaria();
  const [aulaEscolhida, setAulaEscolhida] = useState<string | null>(null);
  const [visao, setVisao] = useState<Visao>('aulas');
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);
  const [dialogoPeriodo, setDialogoPeriodo] = useState<'novo' | 'editar' | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Filtro num período de aulas = gestão daquele período; senão = consulta pelas datas.
  const periodo = filtro.periodoAula ?? undefined;
  const intervalo = filtro.intervalo;

  // GET /financial/balance?lesson_period_id= | ?start_date=&end_date=
  const balanco = useConsulta(periodo ? `p:${periodo.id}` : `i:${intervalo.inicio}:${intervalo.fim}`, () =>
    periodo ? consultarBalanco({ periodoId: periodo.id }) : consultarBalanco({ intervalo }),
  );

  const escolherPeriodo = (id: string | null) => {
    filtro.escolherPeriodoAula(id || null);
    setAulaEscolhida(null);
  };

  const dialogoDePeriodo = dialogoPeriodo ? (
    <PeriodoDialog
      periodo={dialogoPeriodo === 'editar' ? periodo : undefined}
      onDismiss={() => setDialogoPeriodo(null)}
      onSalvo={(salvo, mensagem) => {
        setDialogoPeriodo(null);
        escolherPeriodo(salvo.id);
        avisar('relatorios', mensagem);
      }}
      onExcluido={(mensagem) => {
        setDialogoPeriodo(null);
        escolherPeriodo(null);
        avisar('relatorios', mensagem);
      }}
    />
  ) : null;

  const snackbar = (
    <Snackbar
      key={aviso?.id}
      visible={aviso?.area === 'relatorios'}
      onDismiss={limparAviso}
      duration={3000}
      style={styles.snackbar}
    >
      {aviso?.area === 'relatorios' ? aviso.mensagem : ''}
    </Snackbar>
  );

  if (carregandoRelatorio || erroRelatorio) {
    return (
      <View style={[styles.container, styles.centro]}>
        <StatusBar style="dark" />
        {erroRelatorio ? (
          <>
            <Icon source="cloud-alert-outline" size={36} color={colors.subtext} />
            <Text style={styles.emptyText}>{erroRelatorio}</Text>
            <Button mode="outlined" onPress={recarregarCadastros} textColor={colors.primary} style={styles.outlined}>
              Tentar de novo
            </Button>
          </>
        ) : (
          <ActivityIndicator color={colors.primary} accessibilityLabel="Carregando relatórios" />
        )}
      </View>
    );
  }

  // Nenhum período cadastrado: o primeiro passo é definir o período de aulas.
  if (periodos.length === 0) {
    return (
      <View style={[styles.container, styles.centro]}>
        <StatusBar style="dark" />
        <Icon source="calendar-range" size={40} color={colors.primary} />
        <Text style={styles.vazioTitulo} accessibilityRole="header">
          Nenhum período de aulas
        </Text>
        <Text style={styles.emptyText}>
          Cadastre o período (nome, datas e quantidade de aulas) para lançar as aulas, as ofertas e os gastos.
        </Text>
        <Button
          mode="contained"
          icon="calendar-plus"
          onPress={() => setDialogoPeriodo('novo')}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.botaoPrimeiro}
          labelStyle={styles.botaoLabel}
        >
          Cadastrar período de aulas
        </Button>
        {dialogoDePeriodo}
        {snackbar}
      </View>
    );
  }

  const statusDoPeriodo = new Map(periodos.map((p) => [p.id, p.status]));
  const fechadoDa = (a: Aula) => statusDoPeriodo.get(a.periodoId) === 'fechado';
  const fechado = periodo?.status === 'fechado';
  const futuro = !!periodo && situacaoDoPeriodo(periodo) === 'futuro';

  // Aulas mostradas: as do período escolhido ou as das datas do filtro (de qualquer período).
  const aulasV = periodo
    ? aulasDoPeriodo(periodo.id, aulas)
    : aulas
        .filter((a) => !!a.data && a.data >= intervalo.inicio && a.data <= intervalo.fim)
        .sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''));
  // Padrão: no período aberto, a PRÓXIMA aula a lançar; senão a última.
  const proximaALancar = periodo && !fechado ? aulasV.find((a) => !aulaLancada(a, relatorios)) : undefined;
  const aula = aulasV.find((a) => a.id === aulaEscolhida) ?? proximaALancar ?? aulasV[aulasV.length - 1];

  const turmasF = turmas.filter(filtroFaixa.inclui);
  const linhasDe = (a: Aula, lista = turmasF) => turmasDaAula(a.id, !fechadoDa(a), lista, relatorios);

  const idsAulas = new Set(aulasV.map((a) => a.id));
  const idsTurmas = new Set(turmasF.map((t) => t.id));
  const relatoriosV = relatorios.filter((r) => idsAulas.has(r.aulaId) && idsTurmas.has(r.turmaId));
  const opcoesAulas: OpcaoAula[] = aulasV.map((a) => {
    const linhas = linhasDe(a);
    const lancadas = linhas.filter((l) => l.lancamento).length;
    return {
      aula: a,
      situacao: situacaoDaAula(lancadas, linhas.length, a.semAula),
      lancadas,
      total: linhas.length,
      fechado: fechadoDa(a),
    };
  });
  // Dia sem aula fica fora das contas (não é aula pendente nem lançada).
  const aulasQueHouve = aulasV.filter((a) => !a.semAula).length;
  const aulasLancadas = opcoesAulas.filter((o) => o.situacao === 'completo' || o.situacao === 'parcial').length;
  // Progresso e aviso do fechamento contam TODAS as turmas (o fechamento vale para a escola toda).
  const completasTodas = aulasV.filter((a) => {
    const linhas = linhasDe(a, turmas);
    return situacaoDaAula(linhas.filter((l) => l.lancamento).length, linhas.length, a.semAula) === 'completo';
  }).length;
  const incompletas = aulasQueHouve - completasTodas;

  // "Por turma": turmas com lançamento nas aulas mostradas e, no período aberto, as ativas.
  const idsComLancamento = new Set(relatoriosV.map((r) => r.turmaId));
  const turmasDaVisao = turmasF
    .filter((t) => idsComLancamento.has(t.id) || (!!periodo && !fechado && t.ativa))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const dataDaAula = new Map(aulasV.map((a) => [a.id, a.data]));

  const abrirAula = (id: string) => router.push(`/relatorios/aula/${id}`);
  const abrirGastos = () =>
    router.push(
      periodo
        ? { pathname: '/relatorios/gastos', params: { periodo: periodo.id } }
        : { pathname: '/relatorios/gastos', params: { inicio: intervalo.inicio, fim: intervalo.fim } },
    );

  const filtroPadrao = filtro.periodo === 'periodo' && filtroFaixa.todas;
  const limparFiltros = () => {
    escolherPeriodo(null);
    filtroFaixa.limpar();
  };

  const confirmar = async () => {
    if (!confirmacao) return;
    setOcupado(true);
    if (confirmacao.tipo === 'excluir') {
      const r = await excluirAula(confirmacao.aula.id);
      avisar('relatorios', r.ok ? `${nomeDaAula(confirmacao.aula)} excluída.` : r.erro);
      if (r.ok) setAulaEscolhida(null);
    } else if (periodo) {
      const status = confirmacao.tipo === 'fechar' ? 'fechado' : 'aberto';
      const r = await definirStatusPeriodo(periodo.id, status);
      avisar(
        'relatorios',
        r.ok ? `Período "${periodo.nome}" ${status === 'fechado' ? 'fechado' : 'reaberto'}.` : r.erro,
      );
    }
    setOcupado(false);
    setConfirmacao(null);
  };

  const cartaoDoTopo = periodo ? (
    <PeriodoCard
      periodo={periodo}
      periodos={periodos}
      onEscolher={escolherPeriodo}
      completas={completasTodas}
      totalAulas={aulasQueHouve}
      onNovo={() => setDialogoPeriodo('novo')}
      onEditar={() => setDialogoPeriodo('editar')}
      onFechar={() => setConfirmacao({ tipo: 'fechar' })}
      onReabrir={() => setConfirmacao({ tipo: 'reabrir' })}
      ocupado={ocupado}
      style={largo ? styles.colunaCard : undefined}
    />
  ) : (
    // Consulta por datas: sem gestão de período (criar aula, fechar, editar).
    <View style={[styles.consulta, largo && styles.colunaCard]}>
      <View style={styles.consultaTopo}>
        <View style={styles.consultaIcone}>
          <Icon source="calendar-search" size={22} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.consultaOverline}>Consulta por datas</Text>
          <Text style={styles.consultaTitulo} numberOfLines={1} accessibilityRole="header">
            {filtro.rotulo}
          </Text>
          <Text style={styles.consultaCaption} numberOfLines={2}>
            {descricaoDoIntervalo(intervalo)} · {aulasV.length} {aulasV.length === 1 ? 'aula' : 'aulas'}
          </Text>
        </View>
      </View>
      <View style={styles.avisoClaro}>
        <Icon source="information-outline" size={16} color={colors.subtext} />
        <Text style={styles.avisoClaroTexto}>
          Para criar aulas, fechar ou editar, escolha um período de aulas no filtro.
        </Text>
      </View>
      <Button
        mode="outlined"
        icon="calendar-range"
        onPress={() => escolherPeriodo(null)}
        textColor={colors.primary}
        style={styles.outlined}
        labelStyle={styles.botaoLabel}
      >
        Ver período de aulas atual
      </Button>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 20) + 20 }]}>
        <View style={[styles.pagina, largo && styles.paginaLarga]}>
          <View style={styles.cabecalho}>
            <View style={styles.flex}>
              <Text style={styles.title} accessibilityRole="header">
                Relatórios
              </Text>
              <Text style={styles.summary}>Lançamento por aula · fechamento por período de aulas</Text>
            </View>
            <View style={styles.filtroBotao}>
              <FilterMenu
                Icon={FilterIcon}
                label="Filtrar relatórios por período e faixa etária"
                secoes={[filtro.secao('Período'), filtroFaixa.secao()]}
              />
            </View>
          </View>

          {/* Filtro ativo (o mesmo texto da Home) + atalho para voltar ao padrão. */}
          <View style={styles.filtroAtivo}>
            <Icon source="filter-variant" size={16} color={colors.primary} />
            <Text style={styles.filtroAtivoTexto} numberOfLines={2}>
              {filtro.rotulo} · {filtro.descricao}
              {filtroFaixa.nome ? ` · ${filtroFaixa.nome}` : ''}
            </Text>
            {filtroPadrao ? null : (
              <Button
                compact
                mode="text"
                icon="close"
                onPress={limparFiltros}
                textColor={colors.primary}
                labelStyle={styles.limparLabel}
                accessibilityLabel="Limpar filtros e voltar ao período de aulas atual"
              >
                Limpar
              </Button>
            )}
          </View>

          <View style={[styles.topo, largo && styles.topoLargo]}>
            {cartaoDoTopo}
            <ResumoPeriodo
              totais={somar(relatoriosV)}
              aulas={aulasLancadas}
              balanco={balanco.dado}
              erroBalanco={balanco.erro}
              onTentarDeNovo={balanco.tentarDeNovo}
              onGastos={abrirGastos}
              escopo={periodo ? 'periodo' : 'intervalo'}
              faixaEtaria={filtroFaixa.nome}
              style={largo ? styles.colunaCard : undefined}
            />
          </View>

          <FilterChips
            options={VISOES}
            value={visao}
            onChange={setVisao}
            accessibilityLabel="Forma de visualizar o relatório"
            style={styles.chips}
          />

          <View style={styles.list}>
            {visao === 'aulas' ? (
              <>
                {periodo && !fechado && futuro ? (
                  <View style={styles.aviso}>
                    <Icon source="calendar-clock" size={18} color={colors.primary} />
                    <Text style={styles.avisoTexto}>
                      Este período começa em {dataNumerica(periodo.inicio)}: as aulas podem ser lançadas a partir dessa
                      data.
                    </Text>
                  </View>
                ) : null}

                {aulasV.length === 0 || !aula ? (
                  <View style={styles.empty}>
                    <Icon source="calendar-blank-outline" size={32} color={colors.subtext} />
                    <Text style={styles.emptyText}>
                      {!periodo
                        ? 'Nenhuma aula lançada nestas datas.'
                        : fechado
                          ? 'Este período foi fechado sem aulas.'
                          : 'Este período ainda não tem aulas. Informe quantas aulas ele terá.'}
                    </Text>
                    {periodo && !fechado ? (
                      <Button
                        mode="contained"
                        icon="counter"
                        onPress={() => setDialogoPeriodo('editar')}
                        buttonColor={colors.primary}
                        textColor={colors.white}
                        style={styles.botaoPrimeiro}
                        labelStyle={styles.botaoLabel}
                      >
                        Definir quantidade de aulas
                      </Button>
                    ) : null}
                  </View>
                ) : (
                  <>
                    <AulaSelector
                      opcoes={opcoesAulas}
                      value={aula.id}
                      onChange={setAulaEscolhida}
                      fechado={fechadoDa(aula)}
                    />
                    <AulaCard
                      key={aula.id}
                      aula={aula}
                      linhas={linhasDe(aula)}
                      fechado={fechadoDa(aula)}
                      cabecalho={false}
                      onAbrir={() => abrirAula(aula.id)}
                      onExcluir={() => setConfirmacao({ tipo: 'excluir', aula })}
                    />
                    {!fechadoDa(aula) && turmas.every((t) => !t.ativa) ? (
                      <Text style={styles.footnote}>Nenhuma turma ativa. Cadastre turmas na aba Turmas.</Text>
                    ) : filtroFaixa.nome ? (
                      <Text style={styles.footnote}>
                        Mostrando só as turmas da faixa “{filtroFaixa.nome}” (o total do dia soma só elas).
                      </Text>
                    ) : null}
                  </>
                )}
              </>
            ) : turmasDaVisao.length === 0 ? (
              <View style={styles.empty}>
                <Icon source="google-classroom" size={32} color={colors.subtext} />
                <Text style={styles.emptyText}>
                  {!periodo
                    ? 'Nenhuma turma lançada nestas datas.'
                    : fechado
                      ? 'Nenhuma turma lançada neste período.'
                      : filtroFaixa.nome
                        ? 'Nenhuma turma ativa nesta faixa etária.'
                        : 'Nenhuma turma ativa. Cadastre turmas na aba Turmas.'}
                </Text>
              </View>
            ) : (
              <>
                <View style={[styles.grade, largo && styles.gradeLarga]}>
                  {turmasDaVisao.map((turma) => (
                    <View key={turma.id} style={largo ? styles.gradeItemLargo : undefined}>
                      <TurmaPeriodoCard
                        turma={turma}
                        totalAulas={aulasQueHouve}
                        lancamentos={relatoriosV
                          .filter((r) => r.turmaId === turma.id)
                          .sort((a, b) =>
                            (dataDaAula.get(b.aulaId) ?? '').localeCompare(dataDaAula.get(a.aulaId) ?? ''),
                          )}
                      />
                    </View>
                  ))}
                </View>
                <Text style={styles.footnote}>
                  {periodo ? 'Somas do período.' : 'Somas das aulas destas datas.'} Matriculados = alunos da chamada na
                  aula mais recente lançada.
                </Text>
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmacao?.tipo === 'fechar'}
        title={`Fechar o período "${periodo?.nome ?? ''}"?`}
        message={
          'Depois de fechado, nenhuma aula ou gasto deste período poderá ser lançado ou alterado (dá para reabrir depois).' +
          (incompletas > 0
            ? ` Atenção: ${incompletas} ${incompletas === 1 ? 'aula está' : 'aulas estão'} sem lançamento completo.`
            : '')
        }
        confirmLabel="Fechar"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => !ocupado && setConfirmacao(null)}
        onConfirm={confirmar}
      />

      <ConfirmDialog
        visible={confirmacao?.tipo === 'reabrir'}
        title={`Reabrir o período "${periodo?.nome ?? ''}"?`}
        message="As aulas e os gastos deste período voltam a aceitar lançamentos e alterações até ele ser fechado de novo."
        confirmLabel="Reabrir"
        cancelLabel="Cancelar"
        onDismiss={() => !ocupado && setConfirmacao(null)}
        onConfirm={confirmar}
      />

      <ConfirmDialog
        visible={confirmacao?.tipo === 'excluir'}
        title={confirmacao?.tipo === 'excluir' ? `Excluir a ${nomeDaAula(confirmacao.aula)}?` : ''}
        message={
          confirmacao?.tipo === 'excluir'
            ? `A ${nomeDaAula(confirmacao.aula)}${confirmacao.aula.data ? ` (${dataPorExtenso(confirmacao.aula.data)})` : ''} ainda não tem lançamentos. O período fica com uma aula a menos e as seguintes sobem uma posição.`
            : undefined
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => !ocupado && setConfirmacao(null)}
        onConfirm={confirmar}
      />

      {filtro.dialogo}
      {dialogoDePeriodo}
      {snackbar}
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
  centro: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 32,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  // Largura máxima de leitura: no tablet/navegador o conteúdo fica centralizado.
  pagina: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  paginaLarga: {
    maxWidth: 1120,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  filtroBotao: {
    paddingTop: 6,
  },
  title: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.black,
  },
  summary: {
    marginTop: 2,
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
  filtroAtivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    marginTop: 10,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: 18,
    backgroundColor: colors.navActive,
  },
  filtroAtivoTexto: {
    flex: 1,
    paddingVertical: 8,
    fontFamily: fonts.interMedium,
    fontSize: 12,
    color: colors.primary,
  },
  limparLabel: {
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
    letterSpacing: 0,
    marginHorizontal: 8,
  },
  topo: {},
  topoLargo: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 16,
  },
  colunaCard: {
    flex: 1,
    flexBasis: 0,
    marginTop: 16,
  },
  consulta: {
    gap: 12,
    marginTop: 16,
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  consultaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  consultaIcone: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navActive,
  },
  consultaOverline: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.subtext,
  },
  consultaTitulo: {
    fontFamily: fonts.nunitoBold,
    fontSize: 19,
    color: colors.black,
  },
  consultaCaption: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  avisoClaro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avisoClaroTexto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.subtext,
  },
  vazioTitulo: {
    fontFamily: fonts.nunitoBold,
    fontSize: 20,
    color: colors.black,
  },
  chips: {
    marginTop: 18,
  },
  list: {
    gap: 12,
    marginTop: 14,
  },
  grade: {
    gap: 12,
  },
  gradeLarga: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 16,
  },
  gradeItemLargo: {
    width: '49%',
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
  outlined: {
    alignSelf: 'center',
    borderRadius: 30,
    borderColor: colors.primary,
  },
  botaoPrimeiro: {
    marginTop: 4,
    borderRadius: 30,
  },
  botaoLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.navActive,
  },
  avisoTexto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.primary,
  },
  footnote: {
    marginTop: 4,
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  snackbar: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
});
