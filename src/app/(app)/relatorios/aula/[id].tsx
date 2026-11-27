import { useLocalSearchParams } from 'expo-router';

import { LancamentoForm } from '@/components/LancamentoForm';

/** Lançamento de uma aula: /relatorios/aula/:id (a aula é buscada no banco). */
export default function LancamentoDaAulaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // `key` reinicia o formulário se outra aula for aberta.
  return <LancamentoForm key={id} aulaId={id} />;
}
