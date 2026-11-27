import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { formFieldStyles } from '@/components/FormScreen';
import { colors, fonts } from '@/theme';

type CampoCalendarioProps = {
  label: string;
  /** Texto principal ("05/10/2026 a 31/12/2026"); null = vazio (mostra o `placeholder`). */
  valor: string | null;
  /** Linha menor abaixo do valor ("domingo", "88 dias"). */
  detalhe?: string;
  placeholder: string;
  onPress: () => void;
  error?: boolean;
  disabled?: boolean;
  /** Ícone à esquerda (padrão: calendário). */
  icon?: string;
};

/**
 * Campo de data que abre o CALENDÁRIO (sem digitar), no PADRÃO VISUAL DOS CAMPOS: fundo claro,
 * borda suave, rótulo acima, borda `expense` no erro e `fieldDisabled` quando desabilitado.
 */
export function CampoCalendario({
  label,
  valor,
  detalhe,
  placeholder,
  onPress,
  error,
  disabled,
  icon = 'calendar-month-outline',
}: CampoCalendarioProps) {
  return (
    <View style={styles.bloco}>
      <Text style={[formFieldStyles.label, styles.label]}>{label}</Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valor ?? 'não escolhida'}${detalhe ? `, ${detalhe}` : ''}. Toque para escolher no calendário`}
        accessibilityState={{ disabled: !!disabled }}
        style={({ pressed }) => [
          styles.campo,
          error && styles.campoErro,
          disabled && styles.campoDesabilitado,
          pressed && styles.pressed,
        ]}
      >
        <Icon source={icon} size={22} color={disabled ? colors.subtext : colors.primary} />
        <View style={styles.texto}>
          <Text
            style={[styles.valor, !valor && styles.placeholder, disabled && styles.valorDesabilitado]}
            numberOfLines={1}
          >
            {valor ?? placeholder}
          </Text>
          {detalhe ? (
            <Text style={styles.detalhe} numberOfLines={1}>
              {detalhe}
            </Text>
          ) : null}
        </View>
        {disabled ? null : <Icon source="chevron-down" size={22} color={colors.primary} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    gap: 6,
  },
  label: {
    paddingLeft: 4,
  },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.fieldBackground,
  },
  campoErro: {
    borderWidth: 2,
    borderColor: colors.expense,
  },
  campoDesabilitado: {
    backgroundColor: colors.fieldDisabled,
  },
  pressed: {
    borderColor: colors.primary,
  },
  texto: {
    flex: 1,
  },
  valor: {
    fontFamily: fonts.interMedium,
    fontSize: 16,
    color: colors.textPrimary,
  },
  placeholder: {
    fontFamily: fonts.interRegular,
    color: colors.subtext,
  },
  valorDesabilitado: {
    color: colors.subtext,
  },
  detalhe: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
});
