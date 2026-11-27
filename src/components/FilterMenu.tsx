import { useMemo, useState, type FC, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Divider, Menu, Text } from 'react-native-paper';
import type { SvgProps } from 'react-native-svg';

import { FaixaDeDatasDialog } from '@/components/FaixaDeDatasDialog';
import { useEscola } from '@/data/EscolaContext';
import { PERIODOS, PERIODO_PADRAO, type Periodo } from '@/data/mock';
import {
  descricaoDoIntervalo,
  descricaoDoPeriodo,
  intervaloDoPeriodo,
  ordemDosPeriodos,
  periodoAtual,
  type Intervalo,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';

export type SecaoFiltro = {
  /** Título da seção (só aparece quando o menu tem mais de uma). */
  titulo?: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
};

type FilterMenuProps = {
  Icon: FC<SvgProps>;
  label: string;
  secoes: SecaoFiltro[];
};

const ATRASO_DA_ESCOLHA = 120;

/** Componente global de filtros: ícone "bi:filter-square" que abre um menu (uma ou mais seções). */
export function FilterMenu({ Icon, label, secoes }: FilterMenuProps) {
  const [aberto, setAberto] = useState(false);

  return (
    <Menu
      visible={aberto}
      onDismiss={() => setAberto(false)}
      anchorPosition="bottom"
      contentStyle={styles.menu}
      anchor={
        <Pressable
          onPress={() => setAberto(true)}
          accessibilityRole="button"
          accessibilityLabel={label}
          hitSlop={10}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Icon />
        </Pressable>
      }
    >
      {secoes.map(({ titulo, options, value, onChange }, i) => (
        <View key={titulo ?? i}>
          {i > 0 ? <Divider /> : null}
          {titulo && secoes.length > 1 ? <Text style={styles.menuSecao}>{titulo}</Text> : null}
          {options.map((option) => (
            <Menu.Item
              key={option.value}
              title={option.label}
              leadingIcon={option.value === value ? 'check' : undefined}
              titleStyle={[styles.menuItem, option.value === value && styles.menuItemSelected]}
              dense={secoes.length > 1}
              onPress={() => {
                setAberto(false);
                // Aplica depois que o menu fecha: se a opção abre um pop-up (ex.: "Faixa de
                // datas…"), o mesmo toque não pode cair no fundo do pop-up e fechá-lo na hora.
                setTimeout(() => onChange(option.value), ATRASO_DA_ESCOLHA);
              }}
            />
          ))}
        </View>
      ))}
    </Menu>
  );
}

type EstadoDoFiltro = {
  periodo: Periodo;
  /** Datas escolhidas quando `periodo` = 'faixa'. */
  faixa: Intervalo | null;
  /** Período de aulas escolhido quando `periodo` = 'periodo' (null = o atual). */
  periodoAulaId: string | null;
};

const PREFIXO_PERIODO = 'periodo:';

/**
 * Estado de um filtro de período: dia, semana, mês, um PERÍODO DE AULAS (os cadastrados na
 * tela de Relatórios, um por opção), ano ou FAIXA DE DATAS. Começa no período de aulas atual
 * (sem nenhum cadastrado, no mês atual). Devolve o intervalo e os textos prontos; escolher
 * "Faixa de datas…" abre o pop-up — `dialogo` precisa ser renderizado pela tela e `secao` vai
 * direto para o `FilterMenu`.
 */
export function useFiltroDePeriodo() {
  const { periodos, aulas } = useEscola();
  const [filtro, setFiltro] = useState<EstadoDoFiltro>({ periodo: PERIODO_PADRAO, faixa: null, periodoAulaId: null });
  const [pedindoFaixa, setPedindoFaixa] = useState(false);

  const escolhido = filtro.periodoAulaId ? periodos.find((p) => p.id === filtro.periodoAulaId) : undefined;
  const atual = escolhido ?? periodoAtual(periodos) ?? null;
  // Sem nenhum período de aulas cadastrado, "período de aulas" vira o mês atual.
  const periodo: Periodo = filtro.periodo === 'periodo' && !atual ? 'mes' : filtro.periodo;
  const periodoAula = periodo === 'periodo' ? atual : null;
  const intervalo = intervaloDoPeriodo(periodo, aulas, filtro.faixa, new Date(), atual);
  const ordenados = [...periodos].sort(ordemDosPeriodos);

  const secao = (titulo?: string): SecaoFiltro => ({
    titulo,
    options: PERIODOS.flatMap((p) => {
      if (p.value === 'periodo') {
        return ordenados.map((pa) => ({
          value: `${PREFIXO_PERIODO}${pa.id}`,
          label: `Período: ${pa.nome}${pa.status === 'fechado' ? ' (fechado)' : ''}`,
        }));
      }
      if (p.value === 'faixa' && filtro.faixa) return [{ ...p, label: `Faixa: ${descricaoDoIntervalo(filtro.faixa)}` }];
      return [p];
    }),
    value: periodoAula ? `${PREFIXO_PERIODO}${periodoAula.id}` : periodo,
    onChange: (v) => {
      if (v === 'faixa') setPedindoFaixa(true);
      else if (v.startsWith(PREFIXO_PERIODO)) {
        setFiltro({ periodo: 'periodo', faixa: null, periodoAulaId: v.slice(PREFIXO_PERIODO.length) });
      } else setFiltro({ periodo: v as Periodo, faixa: null, periodoAulaId: null });
    },
  });

  const dialogo: ReactNode = pedindoFaixa ? (
    <FaixaDeDatasDialog
      inicial={filtro.faixa ?? intervalo}
      onDismiss={() => setPedindoFaixa(false)}
      onConfirmar={(faixa) => {
        setPedindoFaixa(false);
        setFiltro({ periodo: 'faixa', faixa, periodoAulaId: null });
      }}
    />
  ) : null;

  return {
    periodo,
    periodoAula,
    intervalo,
    /** "Período de aulas", "Este mês", "Faixa de datas"… */
    rotulo: labelDoPeriodo(periodo),
    /** "4º trimestre de 2026", "novembro de 2026", "10/11/2026 a 25/11/2026"… */
    descricao: descricaoDoPeriodo(periodo, intervalo, periodoAula),
    secao,
    dialogo,
    /** Escolhe um período de aulas (ex.: o seletor da tela de Relatórios). `null` = o atual. */
    escolherPeriodoAula: (id: string | null) => setFiltro({ periodo: 'periodo', faixa: null, periodoAulaId: id }),
  };
}

export const TODAS_AS_FAIXAS = 'todas';

/**
 * Filtro por FAIXA ETÁRIA (Home e Relatórios): só oferece as faixas que têm alguma turma ativa;
 * se a escolhida deixar de ter, volta para "Todas as faixas".
 */
export function useFiltroDeFaixaEtaria() {
  const { faixas, turmas } = useEscola();
  const [escolhida, setEscolhida] = useState<string>(TODAS_AS_FAIXAS);

  const options = useMemo(
    () => [
      { value: TODAS_AS_FAIXAS, label: 'Todas as faixas' },
      ...faixas
        .filter((f) => turmas.some((t) => t.ativa && t.faixaEtariaId === f.id))
        .map((f) => ({ value: f.id, label: f.nome })),
    ],
    [faixas, turmas],
  );
  const faixa = options.some((o) => o.value === escolhida) ? escolhida : TODAS_AS_FAIXAS;
  const todas = faixa === TODAS_AS_FAIXAS;

  return {
    /** Id da faixa ou `TODAS_AS_FAIXAS`. */
    faixa,
    todas,
    /** Nome da faixa escolhida (null = todas). */
    nome: todas ? null : (faixas.find((f) => f.id === faixa)?.nome ?? null),
    /** A turma passa no filtro? */
    inclui: (t: { faixaEtariaId: string }) => todas || t.faixaEtariaId === faixa,
    limpar: () => setEscolhida(TODAS_AS_FAIXAS),
    secao: (titulo = 'Faixa etária'): SecaoFiltro => ({ titulo, options, value: faixa, onChange: setEscolhida }),
  };
}

/** Nome curto do período escolhido ("Período de aulas", "Faixa de datas"). */
export const labelDoPeriodo = (p: Periodo) =>
  p === 'faixa' ? 'Faixa de datas' : (PERIODOS.find((o) => o.value === p)?.label ?? '');

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.6,
  },
  menu: {
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  menuSecao: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 2,
    fontFamily: fonts.interSemiBold,
    fontSize: 12,
    color: colors.subtext,
  },
  menuItem: {
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.black,
  },
  menuItemSelected: {
    fontFamily: fonts.interSemiBold,
    color: colors.primary,
  },
});
