import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Menu, Text } from 'react-native-paper';

import { StatusPill } from '@/components/StatusPill';
import {
  dataDaAulaPorExtenso,
  diaDaSemana,
  diaDoMes,
  mesCurto,
  nomeDaAula,
  type Aula,
  type SituacaoAula,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';

export type OpcaoAula = {
  aula: Aula;
  situacao: SituacaoAula;
  /** Turmas lançadas / turmas da aula (pílula "2/4 turmas"). */
  lancadas: number;
  total: number;
  /** Período desta aula fechado (quando a lista mistura períodos; senão vale o `fechado` da combo). */
  fechado?: boolean;
};

type AulaSelectorProps = {
  /** Aulas do período (qualquer ordem; a lista mostra pelo número, Aula 01 primeiro). */
  opcoes: OpcaoAula[];
  value: string;
  onChange: (aulaId: string) => void;
  /** Período fechado: aula sem lançamento aparece como "Sem lançamento". */
  fechado: boolean;
};

const ICONE: Record<SituacaoAula, string> = {
  completo: 'check-circle',
  parcial: 'progress-check',
  pendente: 'circle-outline',
  sem_aula: 'calendar-remove-outline',
};

function rotuloDaSituacao({ situacao, lancadas, total, fechado: daAula }: OpcaoAula, fechadoCombo: boolean) {
  const fechado = daAula ?? fechadoCombo;
  if (situacao === 'sem_aula') return 'Sem aula';
  if (situacao === 'completo') return 'Completa';
  if (situacao === 'parcial') return `${lancadas}/${total} turmas`;
  return fechado ? 'Sem lançamento' : 'Pendente';
}

function Pilula({ opcao, fechado: fechadoCombo }: { opcao: OpcaoAula; fechado: boolean }) {
  const fechado = opcao.fechado ?? fechadoCombo;
  const label = rotuloDaSituacao(opcao, fechado);
  if (opcao.situacao === 'sem_aula') return <StatusPill tone="muted" label={label} />;
  if (opcao.situacao === 'completo') return <StatusPill tone="ok" icon="check" label={label} />;
  if (opcao.situacao === 'parcial') return <StatusPill tone="info" label={label} />;
  return <StatusPill tone={fechado ? 'muted' : 'warn'} label={label} />;
}

/**
 * Combo das aulas do período de aulas (filtro "Por aula"): mostra só a aula escolhida e abre a lista
 * com todas, cada uma com a situação do lançamento — no lugar de uma fileira de chips que cresce
 * a cada domingo.
 */
export function AulaSelector({ opcoes, value, onChange, fechado }: AulaSelectorProps) {
  const [aberto, setAberto] = useState(false);
  const [largura, setLargura] = useState(0);
  const atual = opcoes.find((o) => o.aula.id === value) ?? opcoes[0];
  // Aulas planejadas: pelo número (as de períodos diferentes, pela data).
  const lista = [...opcoes].sort((a, b) =>
    a.aula.periodoId === b.aula.periodoId
      ? a.aula.numero - b.aula.numero
      : (a.aula.data ?? '').localeCompare(b.aula.data ?? ''),
  );
  const quando = (a: Aula) => (a.data ? `${diaDoMes(a.data)} ${mesCurto(a.data)}` : 'sem data');

  if (!atual) return null;

  return (
    <View style={styles.bloco}>
      <Text style={styles.label}>Aula</Text>
      <Menu
        visible={aberto}
        onDismiss={() => setAberto(false)}
        anchorPosition="bottom"
        contentStyle={[styles.menu, largura > 0 && { width: largura }]}
        anchor={
          <Pressable
            onPress={() => setAberto(true)}
            onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
            accessibilityRole="button"
            accessibilityLabel={`${nomeDaAula(atual.aula)}, ${dataDaAulaPorExtenso(atual.aula)}, ${rotuloDaSituacao(atual, fechado)}. Escolher outra aula`}
            accessibilityState={{ expanded: aberto }}
            style={({ pressed }) => [styles.campo, aberto && styles.campoAberto, pressed && styles.pressed]}
          >
            <View style={styles.texto}>
              <View style={styles.tituloLinha}>
                <Text style={styles.titulo} numberOfLines={1}>
                  {nomeDaAula(atual.aula)}
                </Text>
                <Pilula opcao={atual} fechado={fechado} />
              </View>
              <Text style={styles.data} numberOfLines={1}>
                {atual.aula.data
                  ? `${diaDaSemana(atual.aula.data)}, ${dataDaAulaPorExtenso(atual.aula)}`
                  : 'Sem data: escolha no lançamento'}
              </Text>
            </View>
            <Icon source={aberto ? 'menu-up' : 'menu-down'} size={24} color={colors.primary} />
          </Pressable>
        }
      >
        {lista.map((o) => {
          const escolhida = o.aula.id === atual.aula.id;
          return (
            <Menu.Item
              key={o.aula.id}
              leadingIcon={ICONE[o.situacao]}
              title={`${nomeDaAula(o.aula)} · ${quando(o.aula)} — ${rotuloDaSituacao(o, fechado)}`}
              onPress={() => {
                setAberto(false);
                onChange(o.aula.id);
              }}
              style={styles.item}
              titleStyle={[styles.itemTitulo, escolhida && styles.itemAtual]}
              accessibilityState={{ selected: escolhida }}
            />
          );
        })}
      </Menu>
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    gap: 6,
  },
  label: {
    paddingHorizontal: 4,
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.textPrimary,
  },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.fieldBackground,
  },
  campoAberto: {
    borderColor: colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  texto: {
    flex: 1,
    gap: 2,
  },
  tituloLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titulo: {
    flexShrink: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  data: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  menu: {
    backgroundColor: colors.white,
  },
  item: {
    maxWidth: '100%',
  },
  itemTitulo: {
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.black,
  },
  itemAtual: {
    fontFamily: fonts.interSemiBold,
    color: colors.primary,
  },
});
