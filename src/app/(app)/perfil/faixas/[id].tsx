import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Button, Text } from 'react-native-paper';

import { FaixaEtariaForm } from '@/components/FaixaEtariaForm';
import { useEscola } from '@/data/EscolaContext';
import { colors, fonts } from '@/theme';

export default function EditarFaixaEtariaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { faixas, carregandoCadastros } = useEscola();
  const faixa = faixas.find((f) => f.id === id);

  if (!faixa && carregandoCadastros) {
    return (
      <View style={styles.notFound}>
        <ActivityIndicator color={colors.primary} accessibilityLabel="Carregando faixa etária" />
      </View>
    );
  }

  if (!faixa) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.text}>Faixa etária não encontrada.</Text>
        <Button onPress={() => router.replace('/perfil/faixas')} textColor={colors.primary}>
          Voltar para faixas etárias
        </Button>
      </View>
    );
  }

  // `key` reinicia o formulário se outra faixa for aberta.
  return <FaixaEtariaForm key={faixa.id} faixa={faixa} />;
}

const styles = StyleSheet.create({
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  text: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 18,
    color: colors.black,
  },
});
