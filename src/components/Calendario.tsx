import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';

import { hojeIso, isoDate, type Intervalo } from '@/data/relatorio';
import { colors, fonts } from '@/theme';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const SEMANA_EXTENSO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Mesmos limites das datas digitadas (`isoDaMascara`). */
export const ANO_MIN = 2000;
export const ANO_MAX = 2100;
const ANOS_POR_PAGINA = 12;

type Visao = 'dias' | 'meses' | 'anos';

type CalendarioProps = {
  /** Faixa marcada (início e fim; `fim` null = só o início escolhido). */
  selecao: { inicio: string | null; fim: string | null };
  /** Dia tocado ("AAAA-MM-DD"). */
  onEscolherDia: (iso: string) => void;
  /** Mês que aparece primeiro ("AAAA-MM-DD"; padrão = o do início ou hoje). */
  mesInicial?: string;
  /** Primeiro e último dia que podem ser tocados ("AAAA-MM-DD"; os outros ficam apagados). */
  min?: string;
  max?: string;
};

/**
 * Calendário mensal com escolha de ANO (grade de anos), MÊS (grade de meses) e DIA. Marca o
 * início, o fim e os dias entre eles; hoje fica com contorno; fora de `min`/`max` fica apagado.
 * Usado pela "Faixa de datas" dos filtros, pelas datas do período de aulas e pela data da aula.
 */
export function Calendario({ selecao, onEscolherDia, mesInicial, min, max }: CalendarioProps) {
  const base = mesInicial ?? selecao.inicio ?? hojeIso();
  const [ano, setAno] = useState(Number(base.slice(0, 4)));
  const [mes, setMes] = useState(Number(base.slice(5, 7)) - 1);
  const [visao, setVisao] = useState<Visao>('dias');
  const [paginaAnos, setPaginaAnos] = useState(Number(base.slice(0, 4)) - (Number(base.slice(0, 4)) % ANOS_POR_PAGINA));
  const [largura, setLargura] = useState(0);

  const hoje = hojeIso();
  const celula = largura > 0 ? Math.min(Math.floor(largura / 7), 48) : 40;
  const { inicio, fim } = selecao;

  const irParaMes = (delta: number) => {
    const d = new Date(ano, mes + delta, 1);
    if (d.getFullYear() < ANO_MIN || d.getFullYear() > ANO_MAX) return;
    setAno(d.getFullYear());
    setMes(d.getMonth());
  };

  const abrirAnos = () => {
    setPaginaAnos(ano - (ano % ANOS_POR_PAGINA));
    setVisao(visao === 'anos' ? 'dias' : 'anos');
  };

  // Cabeçalho: setas + "Mês" e "Ano" tocáveis (abrem as grades).
  const setas =
    visao === 'anos'
      ? {
          anterior: () => setPaginaAnos((p) => Math.max(p - ANOS_POR_PAGINA, ANO_MIN - (ANO_MIN % ANOS_POR_PAGINA))),
          proximo: () => setPaginaAnos((p) => Math.min(p + ANOS_POR_PAGINA, ANO_MAX - (ANO_MAX % ANOS_POR_PAGINA))),
          rotulo: 'anos',
        }
      : visao === 'meses'
        ? { anterior: () => setAno((a) => Math.max(a - 1, ANO_MIN)), proximo: () => setAno((a) => Math.min(a + 1, ANO_MAX)), rotulo: 'ano' }
        : { anterior: () => irParaMes(-1), proximo: () => irParaMes(1), rotulo: 'mês' };

  return (
    <View style={styles.bloco} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <View style={styles.cabecalho}>
        <IconButton
          icon="chevron-left"
          size={22}
          iconColor={colors.primary}
          onPress={setas.anterior}
          accessibilityLabel={`${setas.rotulo === 'anos' ? 'Anos' : setas.rotulo === 'ano' ? 'Ano' : 'Mês'} anterior`}
          style={styles.seta}
        />
        <View style={styles.titulos}>
          <Pressable
            onPress={() => setVisao(visao === 'meses' ? 'dias' : 'meses')}
            accessibilityRole="button"
            accessibilityLabel={`Mês: ${MESES[mes]}. Escolher o mês`}
            accessibilityState={{ expanded: visao === 'meses' }}
            style={({ pressed }) => [styles.titulo, visao === 'meses' && styles.tituloAtivo, pressed && styles.pressed]}
          >
            <Text style={[styles.tituloTexto, visao === 'meses' && styles.tituloTextoAtivo]}>{MESES[mes]}</Text>
            <Icon source={visao === 'meses' ? 'menu-up' : 'menu-down'} size={18} color={colors.primary} />
          </Pressable>
          <Pressable
            onPress={abrirAnos}
            accessibilityRole="button"
            accessibilityLabel={`Ano: ${ano}. Escolher o ano`}
            accessibilityState={{ expanded: visao === 'anos' }}
            style={({ pressed }) => [styles.titulo, visao === 'anos' && styles.tituloAtivo, pressed && styles.pressed]}
          >
            <Text style={[styles.tituloTexto, visao === 'anos' && styles.tituloTextoAtivo]}>
              {visao === 'anos' ? `${paginaAnos}–${paginaAnos + ANOS_POR_PAGINA - 1}` : ano}
            </Text>
            <Icon source={visao === 'anos' ? 'menu-up' : 'menu-down'} size={18} color={colors.primary} />
          </Pressable>
        </View>
        <IconButton
          icon="chevron-right"
          size={22}
          iconColor={colors.primary}
          onPress={setas.proximo}
          accessibilityLabel={`${setas.rotulo === 'anos' ? 'Próximos anos' : setas.rotulo === 'ano' ? 'Próximo ano' : 'Próximo mês'}`}
          style={styles.seta}
        />
      </View>

      {visao === 'anos' ? (
        <View style={styles.grade}>
          {Array.from({ length: ANOS_POR_PAGINA }, (_, i) => paginaAnos + i).map((a) => {
            const fora = a < ANO_MIN || a > ANO_MAX;
            const atual = a === ano;
            return (
              <Pressable
                key={a}
                disabled={fora}
                onPress={() => {
                  setAno(a);
                  setVisao('meses');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Ano ${a}`}
                accessibilityState={{ selected: atual, disabled: fora }}
                style={({ pressed }) => [styles.opcao, atual && styles.opcaoAtual, pressed && styles.pressed, fora && styles.fora]}
              >
                <Text style={[styles.opcaoTexto, atual && styles.opcaoTextoAtual]}>{a}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : visao === 'meses' ? (
        <View style={styles.grade}>
          {MESES_CURTOS.map((m, i) => {
            const atual = i === mes;
            return (
              <Pressable
                key={m}
                onPress={() => {
                  setMes(i);
                  setVisao('dias');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${MESES[i]} de ${ano}`}
                accessibilityState={{ selected: atual }}
                style={({ pressed }) => [styles.opcao, atual && styles.opcaoAtual, pressed && styles.pressed]}
              >
                <Text style={[styles.opcaoTexto, atual && styles.opcaoTextoAtual]}>{m}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <>
          <View style={styles.semana}>
            {SEMANA.map((d, i) => (
              <Text key={i} style={[styles.semanaTexto, { width: celula }]} importantForAccessibility="no">
                {d}
              </Text>
            ))}
          </View>
          <View style={[styles.dias, { width: celula * 7 }]}>
            {diasDoMes(ano, mes).map((iso, i) => {
              if (!iso) return <View key={`v${i}`} style={{ width: celula, height: celula }} />;
              const ehInicio = iso === inicio;
              const ehFim = iso === fim;
              const marcado = ehInicio || ehFim;
              const entre = !!inicio && !!fim && iso > inicio && iso < fim;
              // A faixa vira uma "trilha" contínua entre o início e o fim.
              const trilha = !!inicio && !!fim && inicio !== fim && (entre || ehInicio || ehFim);
              const coluna = i % 7;
              const bloqueado = (!!min && iso < min) || (!!max && iso > max);
              return (
                <View key={iso} style={{ width: celula, height: celula }}>
                  {trilha ? (
                    <View
                      style={[
                        styles.trilha,
                        ehInicio && styles.trilhaInicio,
                        ehFim && styles.trilhaFim,
                        coluna === 0 && !ehInicio && styles.trilhaBordaEsq,
                        coluna === 6 && !ehFim && styles.trilhaBordaDir,
                      ]}
                    />
                  ) : null}
                  <Pressable
                    onPress={() => onEscolherDia(iso)}
                    disabled={bloqueado}
                    accessibilityRole="button"
                    accessibilityLabel={`${SEMANA_EXTENSO[coluna]}, ${Number(iso.slice(8, 10))} de ${MESES[mes].toLowerCase()} de ${ano}${ehInicio ? (fim === inicio ? ', escolhido' : ', data inicial') : ''}${ehFim && fim !== inicio ? ', data final' : ''}${iso === hoje ? ', hoje' : ''}${bloqueado ? ', indisponível' : ''}`}
                    accessibilityState={{ selected: marcado, disabled: bloqueado }}
                    style={({ pressed }) => [
                      styles.dia,
                      iso === hoje && !marcado && styles.hoje,
                      marcado && styles.diaMarcado,
                      pressed && !marcado && styles.diaPressionado,
                      bloqueado && styles.fora,
                    ]}
                  >
                    <Text style={[styles.diaTexto, entre && styles.diaTextoEntre, marcado && styles.diaTextoMarcado]}>
                      {Number(iso.slice(8, 10))}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

/** Células do mês: `null` antes do dia 1 (a semana começa no domingo). */
function diasDoMes(ano: number, mes: number): (string | null)[] {
  const primeiro = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const celulas: (string | null)[] = Array.from({ length: primeiro }, () => null);
  for (let d = 1; d <= total; d++) celulas.push(isoDate(new Date(ano, mes, d)));
  return celulas;
}

/**
 * Regra do toque numa faixa: escolhendo o INÍCIO, o dia vira o início (e o fim some se ficar
 * antes dele) e o próximo toque escolhe o fim; escolhendo o FIM, um dia antes do início vira o
 * novo início, senão vira o fim.
 */
export function tocarDiaNaFaixa(
  atual: { inicio: string | null; fim: string | null },
  editando: 'inicio' | 'fim',
  iso: string,
): { selecao: { inicio: string | null; fim: string | null }; editando: 'inicio' | 'fim' } {
  if (editando === 'inicio' || !atual.inicio) {
    const fim = atual.fim && atual.fim >= iso ? atual.fim : null;
    return { selecao: { inicio: iso, fim }, editando: 'fim' };
  }
  if (iso < atual.inicio) return { selecao: { inicio: iso, fim: null }, editando: 'fim' };
  return { selecao: { inicio: atual.inicio, fim: iso }, editando: 'fim' };
}

export const faixaCompleta = (s: { inicio: string | null; fim: string | null }): Intervalo | null =>
  s.inicio && s.fim ? { inicio: s.inicio, fim: s.fim } : null;

const styles = StyleSheet.create({
  bloco: {
    alignSelf: 'stretch',
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  seta: {
    margin: 0,
  },
  titulos: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
  },
  titulo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 6,
    borderRadius: 14,
  },
  tituloAtivo: {
    backgroundColor: colors.navActive,
  },
  tituloTexto: {
    fontFamily: fonts.nunitoBold,
    fontSize: 16,
    color: colors.black,
  },
  tituloTextoAtivo: {
    color: colors.primary,
  },
  pressed: {
    opacity: 0.6,
  },
  semana: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 4,
  },
  semanaTexto: {
    textAlign: 'center',
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
    color: colors.subtext,
  },
  // 7 colunas exatas: a largura (célula × 7) vem do layout medido.
  dias: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'center',
  },
  trilha: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    right: 0,
    backgroundColor: colors.navActive,
  },
  trilhaInicio: {
    left: '50%',
  },
  trilhaFim: {
    right: '50%',
  },
  trilhaBordaEsq: {
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  trilhaBordaDir: {
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
  },
  dia: {
    flex: 1,
    margin: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  hoje: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  diaMarcado: {
    backgroundColor: colors.primary,
  },
  diaPressionado: {
    backgroundColor: colors.fieldDisabled,
  },
  diaTexto: {
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.black,
  },
  diaTextoEntre: {
    color: colors.primary,
    fontFamily: fonts.interMedium,
  },
  diaTextoMarcado: {
    fontFamily: fonts.interSemiBold,
    color: colors.white,
  },
  grade: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    paddingTop: 8,
    paddingBottom: 4,
  },
  opcao: {
    width: '31%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: colors.fieldBackground,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  opcaoAtual: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  opcaoTexto: {
    fontFamily: fonts.interMedium,
    fontSize: 14,
    color: colors.black,
  },
  opcaoTextoAtual: {
    fontFamily: fonts.interSemiBold,
    color: colors.white,
  },
  fora: {
    opacity: 0.35,
  },
});
