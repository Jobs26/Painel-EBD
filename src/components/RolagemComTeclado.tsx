import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Keyboard, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

/** Elemento que sabe medir a própria posição na tela (campo ou bloco rótulo + campo). */
export type Mensuravel = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

const RevelarCampoContext = createContext<(campo?: Mensuravel | null) => void>(() => {});

/**
 * Função que rola a tela até o campo ficar acima do teclado.
 * Os campos chamam no `onFocus` passando a própria ref (o `FormField` já faz isso
 * com o bloco inteiro, rótulo incluído).
 */
export const useRevelarCampo = () => useContext(RevelarCampoContext);

/** Campo em foco segundo o React Native (não existe na versão web). */
function campoEmFoco(): Mensuravel | null {
  const state = TextInput.State as { currentlyFocusedInput?: () => Mensuravel | null };
  return typeof state.currentlyFocusedInput === 'function' ? state.currentlyFocusedInput() : null;
}

/** Espaço livre entre o campo em foco e o teclado (ou o topo da área). */
const MARGEM_CAMPO = 28;

type RolagemComTecladoProps = {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /**
   * Dentro de um pop-up (`DialogComTeclado`): a área tem a altura do conteúdo e só encolhe
   * (passando a rolar) quando o pop-up não cabe acima do teclado. Sem isso, ocupa a tela toda.
   */
  ajustarAoConteudo?: boolean;
  /** Espaço livre entre o campo em foco e a borda da área (padrão 28). */
  margem?: number;
};

/**
 * Área rolável que mantém o campo em foco visível acima do teclado.
 * Nas telas, fica dentro de um `KeyboardAvoidingView behavior="padding"`; nos pop-ups, dentro do
 * `DialogComTeclado`. Os dois encolhem a área quando o teclado abre e aqui rolamos até o campo
 * (o Expo Go não tem o react-native-keyboard-controller).
 */
export function RolagemComTeclado({
  children,
  contentContainerStyle,
  ajustarAoConteudo = false,
  margem = MARGEM_CAMPO,
}: RolagemComTecladoProps) {
  const areaRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const deslocamento = useRef(0);
  const ultimoCampo = useRef<Mensuravel | null>(null);

  const revelarCampo = useCallback((informado?: Mensuravel | null) => {
    if (informado) ultimoCampo.current = informado;
    // Espera o KeyboardAvoidingView aplicar o novo tamanho antes de medir.
    setTimeout(() => {
      const campo = informado ?? ultimoCampo.current ?? campoEmFoco();
      const area = areaRef.current;
      if (!campo || !area) return;
      area.measureInWindow((_ax, areaY, _aw, areaAltura) => {
        campo.measureInWindow((_x, y, _w, altura) => {
          const limiteInferior = areaY + areaAltura - margem;
          const limiteSuperior = areaY + margem;
          // Campo maior que o espaço livre: prioriza mostrar o rótulo (topo do bloco).
          if (y + altura > limiteInferior && altura < limiteInferior - limiteSuperior) {
            scrollRef.current?.scrollTo({ y: deslocamento.current + (y + altura - limiteInferior), animated: true });
          } else if (y < limiteSuperior || y + altura > limiteInferior) {
            scrollRef.current?.scrollTo({ y: Math.max(0, deslocamento.current - (limiteSuperior - y)), animated: true });
          }
        });
      });
    }, 150);
  }, [margem]);

  useEffect(() => {
    // Teclado abriu: revela o último campo focado (o onFocus vem antes do teclado aparecer).
    const mostrou = Keyboard.addListener('keyboardDidShow', () => revelarCampo());
    // Teclado fechou: esquece o campo, para o próximo foco usar o campo certo.
    const escondeu = Keyboard.addListener('keyboardDidHide', () => {
      ultimoCampo.current = null;
    });
    return () => {
      mostrou.remove();
      escondeu.remove();
    };
  }, [revelarCampo]);

  return (
    <View ref={areaRef} style={ajustarAoConteudo ? styles.encolher : styles.flex} collapsable={false}>
      <ScrollView
        ref={scrollRef}
        style={ajustarAoConteudo ? styles.encolher : styles.flex}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
        // O teclado numérico do iOS não tem "OK": arrastar a tela fecha o teclado.
        keyboardDismissMode="on-drag"
        onScroll={(e) => {
          deslocamento.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
      >
        <RevelarCampoContext.Provider value={revelarCampo}>{children}</RevelarCampoContext.Provider>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  // Altura do conteúdo; só encolhe quando falta espaço (aí a ScrollView passa a rolar).
  encolher: {
    flexGrow: 0,
    flexShrink: 1,
  },
});
