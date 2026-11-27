import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Text } from 'react-native-paper';

import { GastoForm } from '@/components/GastoForm';
import { useEscola } from '@/data/EscolaContext';
import type { Gasto } from '@/data/gastos';
import { colors, fonts } from '@/theme';

/** Edição de um gasto: /relatorios/gastos/:id (GET /expenses/:id; só em período de aulas aberto). */
export default function EditarGastoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { carregarGasto, periodos } = useEscola();
  const [estado, setEstado] = useState<{ id: string; gasto: Gasto | null; erro: string | null } | null>(null);

  useEffect(() => {
    let ativo = true;
    carregarGasto(id).then((r) => {
      if (ativo) setEstado({ id, gasto: r.ok ? r.dado : null, erro: r.ok ? null : r.erro });
    });
    return () => {
      ativo = false;
    };
  }, [id, carregarGasto]);

  if (!estado || estado.id !== id) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator color={colors.primary} accessibilityLabel="Carregando gasto" />
      </View>
    );
  }

  const { gasto, erro } = estado;
  const fechado = !!gasto && periodos.find((p) => p.id === gasto.periodoId)?.status === 'fechado';

  if (!gasto || fechado) {
    return (
      <View style={styles.centro}>
        <Text style={styles.text}>
          {fechado ? 'Este gasto é de um período fechado e não pode ser alterado.' : (erro ?? 'Gasto não encontrado.')}
        </Text>
        <Button onPress={() => router.replace('/relatorios/gastos')} textColor={colors.primary}>
          Voltar para gastos
        </Button>
      </View>
    );
  }

  return <GastoForm key={gasto.id} gasto={gasto} />;
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 32,
    backgroundColor: colors.background,
  },
  text: {
    textAlign: 'center',
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 18,
    color: colors.black,
  },
});
