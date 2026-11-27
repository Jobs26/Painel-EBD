import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { RolagemComTeclado } from '@/components/RolagemComTeclado';
import { colors } from '@/theme';

type AuthScreenProps = {
  children: ReactNode;
  /** Distância do topo da tela até o primeiro elemento, como no Figma. */
  paddingTop: number;
  /** Margem lateral dos campos. */
  paddingHorizontal: number;
};

/**
 * Contêiner rolável com fundo creme usado nas telas de autenticação.
 * O teclado nunca cobre o campo em foco nem o rótulo dele (iOS e Android).
 */
export function AuthScreen({ children, paddingTop, paddingHorizontal }: AuthScreenProps) {
  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <StatusBar style="dark" />
      <RolagemComTeclado contentContainerStyle={[styles.content, { paddingTop, paddingHorizontal }]}>
        {children}
      </RolagemComTeclado>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 40,
  },
});
