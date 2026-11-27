import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Menu, Text } from 'react-native-paper';

import { formFieldStyles } from '@/components/FormScreen';
import { colors, fonts } from '@/theme';

export type OpcaoSelect = { value: string; label: string; detalhe?: string };

type SelectFieldProps = {
  label: string;
  opcoes: OpcaoSelect[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
  /** Texto quando não há opções. */
  vazio?: string;
};

/**
 * Campo de seleção (combo) no padrão visual dos campos: rótulo acima, fundo claro, borda
 * `primary` aberto e `expense` com erro. Abre a lista de opções num menu da largura do campo.
 */
export function SelectField({ label, opcoes, value, onChange, placeholder = 'Selecione', error, disabled, vazio }: SelectFieldProps) {
  const [aberto, setAberto] = useState(false);
  const [largura, setLargura] = useState(0);
  const atual = opcoes.find((o) => o.value === value);
  const semOpcoes = opcoes.length === 0;

  return (
    <View style={styles.bloco}>
      <Text style={[formFieldStyles.label, styles.label]}>{label}</Text>
      <Menu
        visible={aberto}
        onDismiss={() => setAberto(false)}
        anchorPosition="bottom"
        contentStyle={[styles.menu, largura > 0 && { width: largura }]}
        anchor={
          <Pressable
            onPress={() => setAberto(true)}
            onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
            disabled={disabled || semOpcoes}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${atual?.label ?? 'nenhum selecionado'}`}
            accessibilityState={{ expanded: aberto, disabled: disabled || semOpcoes }}
            style={({ pressed }) => [
              styles.campo,
              aberto && styles.campoAberto,
              error && styles.campoErro,
              (disabled || semOpcoes) && styles.campoDesabilitado,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[styles.valor, !atual && styles.placeholder, (disabled || semOpcoes) && styles.valorDesabilitado]}
              numberOfLines={1}
            >
              {atual?.label ?? (semOpcoes ? (vazio ?? 'Nenhuma opção') : placeholder)}
            </Text>
            <Icon source={aberto ? 'menu-up' : 'menu-down'} size={24} color={colors.primary} />
          </Pressable>
        }
      >
        {opcoes.map((o) => (
          <Menu.Item
            key={o.value}
            title={o.detalhe ? `${o.label} — ${o.detalhe}` : o.label}
            leadingIcon={o.value === value ? 'check' : undefined}
            onPress={() => {
              setAberto(false);
              onChange(o.value);
            }}
            style={styles.item}
            titleStyle={[styles.itemTitulo, o.value === value && styles.itemAtual]}
          />
        ))}
      </Menu>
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
    gap: 8,
    height: 48,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.fieldBackground,
  },
  campoAberto: {
    borderColor: colors.primary,
  },
  campoErro: {
    borderColor: colors.expense,
  },
  campoDesabilitado: {
    backgroundColor: colors.fieldDisabled,
  },
  pressed: {
    opacity: 0.8,
  },
  valor: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 16,
    color: colors.textPrimary,
  },
  placeholder: {
    color: colors.placeholder,
  },
  valorDesabilitado: {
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
    fontSize: 15,
    color: colors.black,
  },
  itemAtual: {
    fontFamily: fonts.interSemiBold,
    color: colors.primary,
  },
});
