import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  View,
  type KeyboardEvent,
  type LayoutRectangle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog } from 'react-native-paper';

import { RolagemComTeclado } from '@/components/RolagemComTeclado';

/** Espaço entre o pop-up e o teclado (ou o topo da tela) com o teclado aberto. */
const MARGEM_COM_TECLADO = 12;
/** Espaço vertical padrão do pop-up (o Paper usa 44 no Android para não cortar a sombra). */
const MARGEM_SEM_TECLADO = Platform.OS === 'android' ? 44 : 24;
/** Altura mínima do pop-up, para nunca sumir em telas muito baixas. */
const ALTURA_MINIMA = 180;

const ios = Platform.OS === 'ios';

/** Topo do teclado na janela (`screenY`), ou `null` com o teclado fechado. */
function useTopoDoTeclado() {
  const [topo, setTopo] = useState<number | null>(() =>
    Keyboard.isVisible() ? (Keyboard.metrics()?.screenY ?? null) : null,
  );

  useEffect(() => {
    // Mesmos eventos do KeyboardAvoidingView: no iOS antes da animação, no Android depois.
    const abriu = (e: KeyboardEvent) => setTopo(e.endCoordinates.screenY);
    const mostrou = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', abriu);
    const escondeu = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setTopo(null));
    return () => {
      mostrou.remove();
      escondeu.remove();
    };
  }, []);

  return topo;
}

type DialogComTecladoProps = ComponentProps<typeof Dialog>;

/**
 * `Dialog` do Paper que nunca fica atrás do teclado: quando o teclado abre, o pop-up sobe para o
 * espaço livre acima dele (centralizado ali) e, se não couber, encolhe — o conteúdo passa a rolar
 * e o campo em foco é revelado (use `ConteudoDoDialog` no lugar do `Dialog.Content`). Os botões
 * de ação, fora do conteúdo rolável, continuam sempre visíveis.
 *
 * O `Modal` do Paper ocupa a tela inteira e o teclado do Android (edge-to-edge) não encolhe a
 * janela; por isso medimos quanto o teclado cobre a área do Portal (a mesma conta do
 * `KeyboardAvoidingView`) e tiramos esse pedaço de baixo. Fica dentro de um `<Portal>`.
 */
export function DialogComTeclado({ style, children, ...props }: DialogComTecladoProps) {
  const insets = useSafeAreaInsets();
  const topoDoTeclado = useTopoDoTeclado();
  const [area, setArea] = useState<LayoutRectangle | null>(null);

  // Quanto do fundo da área o teclado cobre (0 com o teclado fechado ou fora da área).
  const coberto = area && topoDoTeclado !== null ? Math.max(0, area.y + area.height - topoDoTeclado) : 0;
  // O Modal do Paper já deixa a margem da barra de navegação/home embaixo: não somar duas vezes.
  const abaixo = Math.max(0, coberto - insets.bottom);
  const margem = coberto > 0 ? MARGEM_COM_TECLADO : MARGEM_SEM_TECLADO;
  const alturaMaxima = area
    ? Math.max(ALTURA_MINIMA, area.height - abaixo - insets.top - insets.bottom - 2 * margem)
    : undefined;

  return (
    <>
      {/* Mede a área inteira do Portal (não muda quando o pop-up sobe). */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setArea(e.nativeEvent.layout)} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { bottom: abaixo }]}>
        <Dialog
          {...props}
          style={[style, { marginVertical: margem }, alturaMaxima !== undefined && { maxHeight: alturaMaxima }]}
        >
          {children}
        </Dialog>
      </View>
    </>
  );
}

type ConteudoDoDialogProps = {
  children: ReactNode;
  /** Estilo do conteúdo (ex.: `gap`). O recuo padrão do `Dialog.Content` já vem aplicado. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Conteúdo do `DialogComTeclado` (no lugar do `Dialog.Content`, com o mesmo recuo): tem a altura
 * do conteúdo e, quando o pop-up encolhe por causa do teclado, rola até o campo em foco
 * (rótulo incluído) ficar visível.
 */
export function ConteudoDoDialog({ children, style }: ConteudoDoDialogProps) {
  return (
    <RolagemComTeclado ajustarAoConteudo margem={8} contentContainerStyle={[styles.conteudo, style]}>
      {children}
    </RolagemComTeclado>
  );
}

const styles = StyleSheet.create({
  // Mesmo recuo do `Dialog.Content` do Paper (MD3).
  conteudo: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
});
