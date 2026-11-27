import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Icon, IconButton, Menu, Text } from 'react-native-paper';

import { StatusPill } from '@/components/StatusPill';
import {
  dataNumerica,
  datasDoPeriodo,
  isoDate,
  podeFecharPeriodo,
  situacaoDoPeriodo,
  type PeriodoAula,
} from '@/data/relatorio';
import { colors, fonts } from '@/theme';

type PeriodoCardProps = {
  periodo: PeriodoAula;
  /** Períodos cadastrados, mais recente primeiro (seletor). */
  periodos: PeriodoAula[];
  onEscolher: (id: string) => void;
  /** Aulas com todas as turmas lançadas. */
  completas: number;
  totalAulas: number;
  onNovo: () => void;
  onEditar: () => void;
  onFechar: () => void;
  onReabrir: () => void;
  /** Gravando a troca de status (desabilita os botões). */
  ocupado?: boolean;
  style?: StyleProp<ViewStyle>;
};

const SITUACAO = { futuro: 'a começar', andamento: 'em andamento', encerrado: 'encerrado' } as const;

/** Pílula do status do período: "Em aberto" / "Fechado". */
export function StatusPeriodo({ periodo }: { periodo: Pick<PeriodoAula, 'status'> }) {
  return periodo.status === 'fechado' ? (
    <StatusPill tone="locked" icon="lock" label="Fechado" />
  ) : (
    <StatusPill tone="ok" icon="lock-open-variant-outline" label="Em aberto" />
  );
}

/**
 * Seletor do PERÍODO DE AULAS (setas + lista dos cadastrados) com o nome, as datas, o status, o
 * progresso das aulas, fechar/reabrir, editar e "Novo período".
 */
export function PeriodoCard({
  periodo,
  periodos,
  onEscolher,
  completas,
  totalAulas,
  onNovo,
  onEditar,
  onFechar,
  onReabrir,
  ocupado = false,
  style,
}: PeriodoCardProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const indice = periodos.findIndex((p) => p.id === periodo.id);
  const anterior = periodos[indice + 1];
  const proximo = indice > 0 ? periodos[indice - 1] : undefined;
  const progresso = totalAulas > 0 ? Math.min(completas / totalAulas, 1) : 0;
  const fechado = periodo.status === 'fechado';
  const situacao = situacaoDoPeriodo(periodo);

  return (
    <View style={[styles.card, style]}>
      <View style={styles.selector}>
        <IconButton
          icon="chevron-left"
          size={26}
          iconColor={colors.primary}
          disabled={!anterior}
          onPress={() => anterior && onEscolher(anterior.id)}
          accessibilityLabel="Período anterior"
          style={styles.arrow}
        />
        {/* O Menu do Paper embrulha a âncora numa View sem flex: sem esta View o título
            encosta na seta da esquerda em vez de ficar no centro do cartão. */}
        <View style={styles.menuWrap}>
          <Menu
            visible={menuAberto}
            onDismiss={() => setMenuAberto(false)}
            anchorPosition="bottom"
            contentStyle={styles.menu}
            anchor={
              <Pressable
                onPress={() => setMenuAberto(true)}
                accessibilityRole="button"
                accessibilityLabel={`Período de aulas ${periodo.nome}, ${datasDoPeriodo(periodo)}, ${fechado ? 'fechado' : 'em aberto'}. Escolher período`}
                style={({ pressed }) => [styles.selectorText, pressed && styles.pressed]}
              >
                <Text style={styles.overline}>Período de aulas</Text>
                <View style={styles.titleRow}>
                  <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                    {periodo.nome}
                  </Text>
                  <Icon source="menu-down" size={22} color={colors.primary} />
                </View>
                <Text style={styles.caption} numberOfLines={1}>
                  {datasDoPeriodo(periodo)} · {SITUACAO[situacao]}
                </Text>
              </Pressable>
            }
          >
            {periodos.map((p) => (
              <Menu.Item
                key={p.id}
                title={`${p.nome} — ${p.status === 'fechado' ? 'Fechado' : 'Em aberto'}`}
                leadingIcon={p.status === 'fechado' ? 'lock' : 'lock-open-variant-outline'}
                onPress={() => {
                  setMenuAberto(false);
                  onEscolher(p.id);
                }}
                titleStyle={[styles.menuItem, p.id === periodo.id && styles.menuItemAtual]}
              />
            ))}
          </Menu>
        </View>
        <IconButton
          icon="chevron-right"
          size={26}
          iconColor={colors.primary}
          disabled={!proximo}
          onPress={() => proximo && onEscolher(proximo.id)}
          accessibilityLabel="Próximo período"
          style={styles.arrow}
        />
      </View>

      <View style={styles.statusRow}>
        <StatusPeriodo periodo={periodo} />
        <Text style={styles.progressText}>
          {completas} de {totalAulas} {totalAulas === 1 ? 'aula completa' : 'aulas completas'}
        </Text>
      </View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: totalAulas, now: completas }}
      >
        <View style={[styles.fill, { width: `${progresso * 100}%` }]} />
      </View>

      {fechado ? (
        <>
          <View style={styles.info}>
            <Icon source="lock-outline" size={16} color={colors.subtext} />
            <Text style={styles.infoText}>
              Fechado{periodo.fechadoEm ? ` em ${dataNumerica(isoDate(new Date(periodo.fechadoEm)))}` : ''}. Os
              lançamentos podem ser consultados, mas não alterados.
            </Text>
          </View>
          <Button
            mode="outlined"
            icon="lock-open-variant-outline"
            onPress={onReabrir}
            disabled={ocupado}
            textColor={colors.primary}
            style={styles.outlined}
            labelStyle={styles.buttonLabel}
          >
            Reabrir período
          </Button>
        </>
      ) : podeFecharPeriodo(periodo) ? (
        <Button
          mode="contained"
          icon="lock-outline"
          onPress={onFechar}
          disabled={ocupado}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.closeButton}
          labelStyle={styles.buttonLabel}
        >
          Fechar período
        </Button>
      ) : (
        <View style={styles.info}>
          <Icon source="calendar-clock" size={16} color={colors.subtext} />
          <Text style={styles.infoText}>
            O fechamento fica disponível depois de {dataNumerica(periodo.fim)}.
          </Text>
        </View>
      )}

      <View style={styles.acoes}>
        {fechado ? null : (
          <Button
            mode="text"
            icon="pencil-outline"
            onPress={onEditar}
            disabled={ocupado}
            textColor={colors.primary}
            labelStyle={styles.acaoLabel}
          >
            Editar período
          </Button>
        )}
        <Button
          mode="text"
          icon="calendar-plus"
          onPress={onNovo}
          disabled={ocupado}
          textColor={colors.primary}
          labelStyle={styles.acaoLabel}
        >
          Novo período
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    marginTop: 18,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrow: {
    margin: 0,
  },
  menuWrap: {
    flex: 1,
    minWidth: 0,
  },
  selectorText: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 2,
    borderRadius: 14,
  },
  pressed: {
    backgroundColor: colors.background,
  },
  overline: {
    fontFamily: fonts.interMedium,
    fontSize: 11,
    color: colors.subtext,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    maxWidth: '100%',
  },
  title: {
    flexShrink: 1,
    fontFamily: fonts.nunitoBold,
    fontSize: 19,
    color: colors.black,
  },
  caption: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  menu: {
    backgroundColor: colors.white,
  },
  menuItem: {
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.black,
  },
  menuItemAtual: {
    fontFamily: fonts.interSemiBold,
    color: colors.primary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
  },
  progressText: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
    textAlign: 'right',
  },
  track: {
    height: 8,
    marginHorizontal: 6,
    borderRadius: 4,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.presence,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  infoText: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.subtext,
  },
  closeButton: {
    alignSelf: 'center',
    marginTop: 2,
    borderRadius: 30,
  },
  outlined: {
    alignSelf: 'center',
    borderRadius: 30,
    borderColor: colors.primary,
  },
  buttonLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  acoes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  acaoLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
});
