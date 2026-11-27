import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button, HelperText, Icon, Text } from 'react-native-paper';

import TrainingClassIcon from '@assets/icons/training-class.svg';
import { CampoCalendario } from '@/components/CampoCalendario';
import { ChamadaTurma } from '@/components/ChamadaTurma';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CounterField, MoneyField } from '@/components/CounterField';
import { DataDialog } from '@/components/DataDialog';
import { FormScreen, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { MetricRow, metricasDe } from '@/components/MetricRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SemAulaDialog } from '@/components/SemAulaDialog';
import { StatusPill } from '@/components/StatusPill';
import { useEscola } from '@/data/EscolaContext';
import {
  aulasAnterioresPendentes,
  dataNumerica,
  dataPorExtenso,
  diaDaSemana,
  erroDaDataDaAula,
  hojeIso,
  isoDate,
  limitesDaDataDaAula,
  nomeDaAula,
  somar,
  sugestaoDeDataDaAula,
  totalDe,
  type Aula,
  type Lancamento,
  type LancamentoParaSalvar,
  type LinhaDaAula,
  type Presenca,
  type RelatorioDaAula,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';

/** Valores digitados de uma turma (texto só com dígitos; '' = vazio; ofertas em centavos). */
type Campos = { visitantes: string; biblias: string; revistas: string; ofertas: string };
type CampoContador = Exclude<keyof Campos, 'ofertas'>;
type Formulario = { chamada: Presenca[]; campos: Campos };

const CAMPOS_VAZIOS: Campos = { visitantes: '', biblias: '', revistas: '', ofertas: '' };
const FORMULARIO_VAZIO: Formulario = { chamada: [], campos: CAMPOS_VAZIOS };

const num = (v: string) => (v === '' ? 0 : Number(v));
const contarPresentes = (chamada: Presenca[]) => chamada.filter((p) => p.presente).length;

const preenchido = ({ chamada, campos }: Formulario) =>
  chamada.some((p) => p.presente) || Object.values(campos).some((v) => v !== '');

const iguais = (a: Formulario, b: Formulario) =>
  (Object.keys(a.campos) as (keyof Campos)[]).every((k) => a.campos[k] === b.campos[k]) &&
  a.chamada.length === b.chamada.length &&
  a.chamada.every((p, i) => p.alunoId === b.chamada[i].alunoId && p.presente === b.chamada[i].presente);

/** Números do formulário. Matriculados = alunos da chamada (snapshot ou alunos ativos hoje). */
const lancamentoDe = ({ chamada, campos }: Formulario): Lancamento => ({
  matriculados: chamada.length,
  presentes: contarPresentes(chamada),
  visitantes: num(campos.visitantes),
  biblias: num(campos.biblias),
  revistas: num(campos.revistas),
  ofertas: num(campos.ofertas) / 100,
});

const formularioDaLinha = (l: LinhaDaAula): Formulario => ({
  chamada: l.chamada.map((p) => ({ ...p })),
  campos: l.lancado
    ? {
        visitantes: String(l.visitantes),
        biblias: String(l.biblias),
        revistas: String(l.revistas),
        ofertas: l.ofertas > 0 ? String(Math.round(l.ofertas * 100)) : '',
      }
    : CAMPOS_VAZIOS,
});

/** "Aula 01", "Aulas 01 e 02", "Aulas 01, 02 e 03" (ou "5 aulas anteriores"). */
function nomesDasAulas(lista: Aula[]): string {
  if (lista.length === 1) return nomeDaAula(lista[0]);
  if (lista.length > 4) return `${lista.length} aulas anteriores`;
  const numeros = lista.map((a) => nomeDaAula(a).replace('Aula ', ''));
  return `Aulas ${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}`;
}

/**
 * Lançamento de uma aula (GET/PUT /lessons/:id/reports): no topo a DATA DA AULA (obrigatória,
 * escolhida no calendário: dentro do período, até hoje e entre as datas da aula anterior e da
 * seguinte); depois um card por turma com a chamada (presentes), matriculados automáticos,
 * visitantes, total, bíblias, revistas e oferta, e o Relatório Final (total do dia) somando tudo
 * em tempo real. Período fechado = só consulta. Abrir uma aula ainda não lançada com alguma
 * ANTERIOR pendente mostra um pop-up de aviso ("Continuar" ou "Voltar").
 * "Não houve aula neste dia" (PATCH /lessons/:id/no-class) abre o pop-up da observação; só
 * depois dela o "Salvar" é liberado. Aula com turmas já lançadas não pode ser marcada.
 */
export function LancamentoForm({ aulaId }: { aulaId: string }) {
  const { carregarRelatorioDaAula } = useEscola();
  const [relatorio, setRelatorio] = useState<RelatorioDaAula | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    carregarRelatorioDaAula(aulaId).then((r) => {
      if (!ativo) return;
      if (r.ok) setRelatorio(r.dado);
      else setErro(r.erro);
    });
    return () => {
      ativo = false;
    };
  }, [aulaId, carregarRelatorioDaAula, tentativa]);

  if (!relatorio) {
    return (
      <FormScreen title="Lançamento da aula" fallbackHref="/relatorios" dirty={false}>
        <View style={styles.carregando}>
          {erro ? (
            <>
              <Text style={styles.vazio}>{erro}</Text>
              <Button
                mode="outlined"
                onPress={() => {
                  setErro(null);
                  setTentativa((n) => n + 1);
                }}
                textColor={colors.primary}
                style={styles.tentar}
              >
                Tentar de novo
              </Button>
            </>
          ) : (
            <ActivityIndicator color={colors.primary} accessibilityLabel="Carregando a aula" />
          )}
        </View>
      </FormScreen>
    );
  }

  return <FormularioDaAula relatorio={relatorio} />;
}

function FormularioDaAula({ relatorio }: { relatorio: RelatorioDaAula }) {
  const { salvarRelatorioDaAula, definirSemAula, avisar, aulas, relatorios } = useEscola();
  const { aula, periodo, turmas: linhas } = relatorio;
  const somenteLeitura = periodo.status === 'fechado';

  // Data da aula: obrigatória para salvar (aula planejada nasce sem data).
  const [data, setData] = useState<string | null>(aula.data);
  const [dialogoData, setDialogoData] = useState(false);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const dataMudou = data !== aula.data;
  const limites = limitesDaDataDaAula(aula, periodo, aulas);
  const semDiaLivre = limites.min > limites.max;
  const erroData = tentouSalvar ? erroDaDataDaAula(data, aula, limites, periodo) : null;
  const descricaoLimites = [
    limites.anterior?.data ? `depois da ${nomeDaAula(limites.anterior)} (${dataNumerica(limites.anterior.data)})` : null,
    limites.proxima?.data ? `antes da ${nomeDaAula(limites.proxima)} (${dataNumerica(limites.proxima.data)})` : null,
  ].filter(Boolean);
  const avisoSemDia = !semDiaLivre
    ? null
    : periodo.inicio > hojeIso()
      ? `O período começa em ${dataNumerica(periodo.inicio)}: as aulas podem ser lançadas a partir dessa data.`
      : `Não há dia livre para a ${nomeDaAula(aula)} ${descricaoLimites.join(' e ')}.`;

  // Aviso ao abrir uma aula ainda não lançada com alguma ANTERIOR pendente (pode continuar).
  const [pendentes] = useState(() =>
    somenteLeitura || aula.semAula || linhas.some((l) => l.lancado) ? [] : aulasAnterioresPendentes(aula, aulas, relatorios),
  );
  const [avisoOrdem, setAvisoOrdem] = useState(pendentes.length > 0);

  // "Não houve aula": a observação (motivo) fica pendente na tela até o "Salvar".
  const semAulaInicial = aula.semAula ? (aula.observacao ?? '') : null;
  const [semAula, setSemAula] = useState<string | null>(semAulaInicial);
  const [dialogoSemAula, setDialogoSemAula] = useState(false);
  const semAulaMudou = semAula !== semAulaInicial;
  // Opção escolhida: aula com lançamentos gravados não pode ser marcada (o banco também recusa).
  const temLancamentoGravado = linhas.some((l) => l.lancado);

  const [inicial] = useState<Record<string, Formulario>>(() =>
    Object.fromEntries(linhas.map((l) => [l.turmaId, formularioDaLinha(l)])),
  );
  const [formularios, setFormularios] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  const formularioDa = (turmaId: string) => formularios[turmaId] ?? FORMULARIO_VAZIO;
  const alterarChamada = (turmaId: string, chamada: Presenca[]) => {
    setErroSalvar(null);
    setFormularios((atual) => ({ ...atual, [turmaId]: { ...(atual[turmaId] ?? FORMULARIO_VAZIO), chamada } }));
  };
  const alterarCampo = (turmaId: string, chave: keyof Campos, valor: string) => {
    setErroSalvar(null);
    setFormularios((atual) => {
      const f = atual[turmaId] ?? FORMULARIO_VAZIO;
      return { ...atual, [turmaId]: { ...f, campos: { ...f.campos, [chave]: valor } } };
    });
  };

  const mudadas = linhas.filter((l) => !iguais(formularioDa(l.turmaId), inicial[l.turmaId] ?? FORMULARIO_VAZIO));
  // Dia sem aula: só a observação conta (os campos das turmas ficam escondidos).
  const alterado = dataMudou || (semAula !== null ? semAulaMudou : semAulaMudou || mudadas.length > 0);
  const lancadas = linhas.filter((l) => preenchido(formularioDa(l.turmaId)));
  const totais = somar(lancadas.map((l) => lancamentoDe(formularioDa(l.turmaId))));

  const salvar = async () => {
    if (somenteLeitura || salvando || !alterado) return;
    setErroSalvar(null);
    setTentouSalvar(true);
    // A data da aula é obrigatória (e precisa respeitar o período e a ordem das aulas).
    const problemaData = erroDaDataDaAula(data, aula, limites, periodo);
    if (problemaData || !data) {
      // O campo fica no topo da tela: o aviso do rodapé diz onde corrigir.
      setErroSalvar(`${problemaData ?? 'Informe a data da aula.'} Veja o campo “Data da aula”, no topo.`);
      return;
    }

    if (semAula !== null) {
      setSalvando(true);
      const r = await definirSemAula(aula.id, semAula, data);
      setSalvando(false);
      if (!r.ok) {
        setErroSalvar(r.erro);
        return;
      }
      avisar('relatorios', `${nomeDaAula(aula)} (${dataNumerica(data)}): registrado que não houve aula.`);
      sairDoFormulario('/relatorios');
      return;
    }

    // Voltou a ter aula: primeiro desfaz o "não houve aula", depois grava as turmas.
    if (semAulaMudou) {
      setSalvando(true);
      const r = await definirSemAula(aula.id, null);
      setSalvando(false);
      if (!r.ok) {
        setErroSalvar(r.erro);
        return;
      }
      if (mudadas.length === 0 && !dataMudou) {
        avisar('relatorios', `${nomeDaAula(aula)}: o dia voltou a aceitar lançamentos.`);
        sairDoFormulario('/relatorios');
        return;
      }
    }

    const lista: LancamentoParaSalvar[] = mudadas.flatMap((l): LancamentoParaSalvar[] => {
      const f = formularioDa(l.turmaId);
      if (!preenchido(f)) return l.lancado ? [{ turmaId: l.turmaId, remover: true }] : [];
      const n = lancamentoDe(f);
      return [
        {
          turmaId: l.turmaId,
          presentes: f.chamada.filter((p) => p.presente).map((p) => p.alunoId),
          visitantes: n.visitantes,
          biblias: n.biblias,
          revistas: n.revistas,
          ofertas: n.ofertas,
        },
      ];
    });
    setSalvando(true);
    const r = await salvarRelatorioDaAula(aula.id, data, lista);
    setSalvando(false);
    if (!r.ok) {
      setErroSalvar(r.erro);
      return;
    }
    const gravadas = r.dado.relatorios.length;
    const quando = `${nomeDaAula(aula)} (${dataNumerica(data)})`;
    avisar(
      'relatorios',
      gravadas > 0
        ? `${quando} salva (${gravadas} de ${r.dado.turmas.length} turmas).`
        : linhas.some((l) => l.lancado)
          ? `${quando}: lançamentos removidos.`
          : `${quando}: data salva, nenhuma turma lançada ainda.`,
    );
    sairDoFormulario('/relatorios');
  };

  const contadores: { chave: CampoContador; label: string }[] = [
    { chave: 'biblias', label: 'Bíblias' },
    { chave: 'revistas', label: 'Revistas' },
  ];

  return (
    <FormScreen
      title={`${nomeDaAula(aula)} · ${data ? dataPorExtenso(data) : 'sem data'}`}
      subtitle={`${periodo.nome} · ${somenteLeitura ? 'fechado' : 'em aberto'}`}
      fallbackHref="/relatorios"
      dirty={alterado && !salvando}
      footer={
        somenteLeitura ? undefined : (
          <View style={styles.rodape}>
            {erroSalvar ? (
              <HelperText type="error" visible style={[formFieldStyles.helper, styles.erroSalvar]}>
                {erroSalvar}
              </HelperText>
            ) : null}
            <PrimaryButton
              title={salvando ? 'Salvando…' : semAula !== null ? 'Salvar sem aula' : 'Salvar lançamento'}
              width={260}
              height={48}
              onPress={salvar}
              disabled={!alterado || salvando}
              labelStyle={formFieldStyles.saveLabel}
            />
          </View>
        )
      }
    >
      {somenteLeitura ? (
        <View style={styles.aviso}>
          <Icon source="lock-outline" size={20} color={colors.primary} />
          <Text style={styles.avisoTexto}>
            Período fechado
            {periodo.fechadoEm ? ` em ${dataNumerica(isoDate(new Date(periodo.fechadoEm)))}` : ''}. Os dados podem
            ser consultados, mas não alterados.
          </Text>
        </View>
      ) : semAula === null ? (
        <View style={styles.aviso}>
          <Icon source="information-outline" size={20} color={colors.primary} />
          <Text style={styles.avisoTexto}>
            Matriculados = alunos ativos da turma (fica guardado no primeiro lançamento). Marque os presentes e preencha
            os demais campos; vazio conta como zero e turma sem nada marcado fica pendente.
          </Text>
        </View>
      ) : null}

      {/* Data da aula: obrigatória, acima dos cards das turmas. */}
      <View style={styles.dataCard}>
        <CampoCalendario
          label="Data da aula *"
          valor={data ? dataNumerica(data) : null}
          detalhe={data ? diaDaSemana(data) : undefined}
          placeholder="Escolher no calendário"
          onPress={() => setDialogoData(true)}
          error={!!erroData}
          disabled={somenteLeitura || salvando || (semDiaLivre && !data)}
        />
        {erroData ? (
          <HelperText type="error" visible style={styles.dataAjuda}>
            {erroData}
          </HelperText>
        ) : avisoSemDia && !somenteLeitura ? (
          <Text style={styles.dataDica}>{avisoSemDia}</Text>
        ) : !somenteLeitura && !data ? (
          <Text style={styles.dataDica}>
            {`Obrigatória para salvar. Dentro do período (${dataNumerica(periodo.inicio)} a ${dataNumerica(periodo.fim)})${
              descricaoLimites.length > 0 ? `, ${descricaoLimites.join(' e ')}` : ''
            }.`}
          </Text>
        ) : null}
      </View>

      {semAula !== null ? (
        <View style={styles.semAula} accessible={somenteLeitura} accessibilityLabel={`Não houve aula. Motivo: ${semAula}`}>
          <View style={styles.semAulaHeader}>
            <View style={styles.semAulaIcone}>
              <Icon source="calendar-remove-outline" size={22} color={colors.white} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.semAulaTitulo} accessibilityRole="header">
                Não houve aula neste dia
              </Text>
              <Text style={styles.caption}>
                {semAulaMudou ? 'Toque em “Salvar sem aula” para registrar.' : 'Dia desconsiderado nos lançamentos.'}
              </Text>
            </View>
            {semAulaMudou ? <StatusPill tone="warn" label="Não salvo" /> : null}
          </View>
          <Text style={styles.semAulaRotulo}>Observação (motivo)</Text>
          <Text style={styles.semAulaObservacao}>{semAula}</Text>
          {somenteLeitura ? null : (
            <View style={styles.semAulaAcoes}>
              <Button
                mode="outlined"
                icon="pencil-outline"
                onPress={() => setDialogoSemAula(true)}
                disabled={salvando}
                textColor={colors.primary}
                style={styles.semAulaBotao}
                labelStyle={styles.semAulaBotaoLabel}
              >
                Editar motivo
              </Button>
              <Button
                mode="text"
                icon="calendar-check-outline"
                onPress={() => {
                  setErroSalvar(null);
                  setSemAula(null);
                }}
                disabled={salvando}
                textColor={colors.primary}
                labelStyle={styles.semAulaBotaoLabel}
              >
                Houve aula
              </Button>
            </View>
          )}
        </View>
      ) : (
        <>
          {somenteLeitura ? null : (
            <View style={styles.semAulaEntrada}>
              <Button
                mode="outlined"
                icon="calendar-remove-outline"
                onPress={() => setDialogoSemAula(true)}
                disabled={salvando || temLancamentoGravado}
                textColor={colors.expense}
                style={[styles.semAulaBotao, styles.semAulaBotaoAlerta, temLancamentoGravado && styles.bloqueado]}
                labelStyle={styles.semAulaBotaoLabel}
                accessibilityHint={
                  temLancamentoGravado
                    ? 'Bloqueado: a aula já tem turmas lançadas'
                    : 'Abre o pop-up para escrever o motivo de não ter tido aula'
                }
              >
                Não houve aula neste dia
              </Button>
              {temLancamentoGravado ? (
                <Text style={styles.semAulaBloqueio}>
                  Esta aula já tem turmas lançadas. Para marcar que não houve aula, apague os lançamentos das turmas
                  antes (deixe os campos vazios e salve).
                </Text>
              ) : null}
            </View>
          )}
          <View style={styles.resumo}>
            <View style={styles.resumoHeader}>
              <Text style={styles.resumoTitulo}>Relatório final (total do dia)</Text>
              <Text style={styles.resumoOferta}>{formatBRL(totais.ofertas)}</Text>
            </View>
            <Text style={styles.resumoCaption}>
              {lancadas.length} de {linhas.length} turmas preenchidas
            </Text>
            <MetricRow valores={metricasDe(totais)} destaque sobreEscuro />
          </View>

          {linhas.length === 0 ? (
            <Text style={styles.vazio}>
              {somenteLeitura ? 'Nenhuma turma lançada nesta aula.' : 'Nenhuma turma ativa. Cadastre turmas na aba Turmas.'}
            </Text>
          ) : null}

          {linhas.map((linha) => {
            const f = formularioDa(linha.turmaId);
            const lancada = preenchido(f);
            const presentes = contarPresentes(f.chamada);
            const nomeDe = (alunoId: string) => f.chamada.find((p) => p.alunoId === alunoId)?.nome ?? 'Aluno';

            return (
              <View key={linha.turmaId} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.icon}>
                    <TrainingClassIcon />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.turma} numberOfLines={1}>
                      {linha.nome}
                      {linha.ativa ? '' : ' (desativada)'}
                    </Text>
                    <Text style={styles.caption}>
                      {f.chamada.length} {f.chamada.length === 1 ? 'matriculado' : 'matriculados'}
                      {linha.lancado ? '' : ' · calculado agora'}
                    </Text>
                  </View>
                  {lancada ? (
                    <StatusPill tone="ok" icon="check" label="Lançada" />
                  ) : (
                    <StatusPill tone={somenteLeitura ? 'muted' : 'warn'} label="Pendente" />
                  )}
                </View>

                <ChamadaTurma
                  turmaNome={linha.nome}
                  chamada={f.chamada}
                  nomeDe={nomeDe}
                  onChange={(chamada) => alterarChamada(linha.turmaId, chamada as Presenca[])}
                  somenteLeitura={somenteLeitura || salvando}
                />

                <View style={styles.divisor} />

                <CounterField
                  label="Visitantes"
                  contexto={linha.nome}
                  value={f.campos.visitantes}
                  onChange={(v) => alterarCampo(linha.turmaId, 'visitantes', v)}
                  somenteLeitura={somenteLeitura || salvando}
                />

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total (presentes + visitantes)</Text>
                  <Text style={styles.totalValor}>
                    {lancada ? totalDe({ presentes, visitantes: num(f.campos.visitantes) }) : '—'}
                  </Text>
                </View>

                {contadores.map(({ chave, label }) => (
                  <CounterField
                    key={chave}
                    label={label}
                    contexto={linha.nome}
                    value={f.campos[chave]}
                    onChange={(v) => alterarCampo(linha.turmaId, chave, v)}
                    somenteLeitura={somenteLeitura || salvando}
                  />
                ))}

                <MoneyField
                  label="Oferta"
                  contexto={linha.nome}
                  value={f.campos.ofertas}
                  onChange={(v) => alterarCampo(linha.turmaId, 'ofertas', v)}
                  somenteLeitura={somenteLeitura || salvando}
                />
              </View>
            );
          })}
        </>
      )}

      {dialogoSemAula ? (
        <SemAulaDialog
          dia={data ? dataPorExtenso(data) : 'este dia'}
          observacaoInicial={semAula ?? ''}
          onDismiss={() => setDialogoSemAula(false)}
          onConfirmar={(observacao) => {
            setDialogoSemAula(false);
            setErroSalvar(null);
            setSemAula(observacao);
          }}
        />
      ) : null}

      {dialogoData ? (
        <DataDialog
          titulo={`Data da ${nomeDaAula(aula)}`}
          inicial={data}
          min={limites.min}
          max={limites.max}
          descricao={`Escolha um dia entre ${dataNumerica(limites.min)} e ${dataNumerica(limites.max)}${
            descricaoLimites.length > 0 ? `: ${descricaoLimites.join(' e ')}` : ''
          }.`}
          sugestao={sugestaoDeDataDaAula(limites)}
          onDismiss={() => setDialogoData(false)}
          onConfirmar={(iso) => {
            setDialogoData(false);
            setErroSalvar(null);
            setData(iso);
          }}
        />
      ) : null}

      <ConfirmDialog
        visible={avisoOrdem}
        title={`${nomesDasAulas(pendentes)} ainda não ${pendentes.length === 1 ? 'foi lançada' : 'foram lançadas'}`}
        message={`Você vai lançar a ${nomeDaAula(aula)} antes de ${
          pendentes.length === 1 ? 'lançar a aula anterior' : 'lançar as aulas anteriores'
        }. ${
          pendentes.length === 1 ? 'Ela continua disponível' : 'Elas continuam disponíveis'
        } para lançar depois, com data anterior à desta aula. Deseja continuar?`}
        confirmLabel="Continuar"
        cancelLabel="Voltar"
        onConfirm={() => setAvisoOrdem(false)}
        onDismiss={() => {
          setAvisoOrdem(false);
          sairDoFormulario('/relatorios');
        }}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  carregando: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 48,
  },
  tentar: {
    borderRadius: 30,
    borderColor: colors.primary,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.navActive,
  },
  avisoTexto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.primary,
  },
  dataCard: {
    gap: 4,
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  dataAjuda: {
    marginTop: 0,
    paddingHorizontal: 4,
  },
  dataDica: {
    paddingHorizontal: 4,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.subtext,
  },
  // Relatório final em destaque (azul-marinho), diferente dos cards brancos das turmas.
  resumo: {
    gap: 8,
    padding: 14,
    borderRadius: 20,
    backgroundColor: colors.primary,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  resumoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resumoTitulo: {
    flex: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 16,
    color: colors.white,
  },
  resumoOferta: {
    fontFamily: fonts.interSemiBold,
    fontSize: 15,
    color: colors.oferta,
  },
  resumoCaption: {
    marginTop: -6,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.navActive,
  },
  semAula: {
    gap: 8,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.expense,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  semAulaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  semAulaIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.expense,
  },
  semAulaTitulo: {
    fontFamily: fonts.nunitoBold,
    fontSize: 17,
    color: colors.black,
  },
  semAulaRotulo: {
    marginTop: 4,
    fontFamily: fonts.interMedium,
    fontSize: 12,
    color: colors.subtext,
  },
  semAulaObservacao: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.background,
    fontFamily: fonts.interRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  semAulaAcoes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  semAulaEntrada: {
    alignItems: 'center',
    gap: 6,
  },
  semAulaBotao: {
    borderRadius: 30,
    borderColor: colors.primary,
  },
  semAulaBotaoAlerta: {
    borderColor: colors.expense,
  },
  bloqueado: {
    borderColor: colors.fieldBorder,
  },
  semAulaBotaoLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 14,
    letterSpacing: 0,
  },
  semAulaBloqueio: {
    paddingHorizontal: 12,
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.subtext,
  },
  vazio: {
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.subtext,
  },
  card: {
    gap: 4,
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navActive,
  },
  turma: {
    fontFamily: fonts.nunitoBold,
    fontSize: 17,
    color: colors.black,
  },
  caption: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  divisor: {
    height: 1,
    marginVertical: 6,
    backgroundColor: colors.line,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.navActive,
  },
  totalLabel: {
    flex: 1,
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.primary,
  },
  totalValor: {
    fontFamily: fonts.nunitoBold,
    fontSize: 17,
    color: colors.primary,
  },
  rodape: {
    alignItems: 'center',
    gap: 4,
  },
  erroSalvar: {
    textAlign: 'center',
  },
});
