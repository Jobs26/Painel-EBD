import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, HelperText, IconButton, Snackbar, Switch, Text } from 'react-native-paper';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { sairDoFormulario } from '@/components/FormScreen';
import { useEscola } from '@/data/EscolaContext';
import { descricaoIdade, type FaixaEtaria } from '@/data/turmas';
import { colors, fonts } from '@/theme';

const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${n} ${n === 1 ? singular : pluralForm}`;

/** Perfil → Faixas etárias: lista, ativar/desativar e acesso ao cadastro/edição. */
export default function FaixasEtariasScreen() {
  const insets = useSafeAreaInsets();
  const {
    faixas,
    turmas,
    carregandoCadastros,
    erroCadastros,
    recarregarCadastros,
    definirFaixaAtiva,
    aviso,
    avisar,
    limparAviso,
  } = useEscola();
  const [desativando, setDesativando] = useState<FaixaEtaria | null>(null);
  const [alterando, setAlterando] = useState<string | null>(null);

  const turmasPorFaixa = useMemo(() => {
    const mapa = new Map<string, number>();
    turmas.forEach((t) => mapa.set(t.faixaEtariaId, (mapa.get(t.faixaEtariaId) ?? 0) + 1));
    return mapa;
  }, [turmas]);

  const lista = [...faixas].sort((a, b) => Number(b.ativa) - Number(a.ativa));
  const ativas = faixas.filter((f) => f.ativa).length;

  const definirAtiva = async (faixa: FaixaEtaria, ativa: boolean) => {
    setAlterando(faixa.id);
    const resultado = await definirFaixaAtiva(faixa.id, ativa);
    setAlterando(null);
    avisar('faixas', resultado.ok ? `"${faixa.nome}" ${ativa ? 'reativada' : 'desativada'}.` : resultado.erro);
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <IconButton
          icon="arrow-left"
          size={24}
          iconColor={colors.black}
          onPress={() => sairDoFormulario('/perfil')}
          accessibilityLabel="Voltar"
          style={styles.back}
        />
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            Faixas etárias
          </Text>
          <Text style={styles.subtitle}>
            {carregandoCadastros ? 'Carregando…' : `${plural(faixas.length, 'faixa')} · ${plural(ativas, 'ativa')}`}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.explicacao}>
          As faixas aparecem no cadastro de turmas e ajudam a recomendar a turma do aluno pela idade.
        </Text>

        <Button
          mode="contained"
          icon="plus"
          onPress={() => router.push('/perfil/faixas/nova')}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.nova}
          labelStyle={styles.novaLabel}
        >
          Nova faixa etária
        </Button>

        {erroCadastros ? (
          <View style={styles.erro}>
            <HelperText type="error" visible>
              {erroCadastros}
            </HelperText>
            <Button onPress={recarregarCadastros} textColor={colors.primary}>
              Tentar de novo
            </Button>
          </View>
        ) : null}

        <View style={styles.card}>
          {lista.length === 0 ? (
            <Text style={styles.vazio}>{carregandoCadastros ? 'Carregando faixas…' : 'Nenhuma faixa cadastrada.'}</Text>
          ) : (
            lista.map((faixa, i) => {
              const n = turmasPorFaixa.get(faixa.id) ?? 0;
              const idade = descricaoIdade(faixa);
              const editar = () => router.push(`/perfil/faixas/${faixa.id}`);
              return (
                <View key={faixa.id} style={[styles.linha, i === lista.length - 1 && styles.ultima]}>
                  <Pressable
                    onPress={editar}
                    accessibilityRole="button"
                    accessibilityLabel={faixa.nome}
                    accessibilityHint="Abre a edição da faixa"
                    style={({ pressed }) => [styles.info, !faixa.ativa && styles.inativa, pressed && styles.pressed]}
                  >
                    <Text style={styles.nome} numberOfLines={1}>
                      {faixa.nome}
                    </Text>
                    <Text style={styles.detalhe} numberOfLines={1}>
                      {[idade || 'Sem idade definida', plural(n, 'turma'), faixa.ativa ? '' : 'Inativa']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Pressable>
                  <IconButton
                    icon="pencil-outline"
                    size={20}
                    iconColor={colors.primary}
                    onPress={editar}
                    accessibilityLabel={`Editar ${faixa.nome}`}
                    style={styles.editar}
                  />
                  <Switch
                    value={faixa.ativa}
                    disabled={alterando === faixa.id}
                    onValueChange={(ativa) => (ativa ? definirAtiva(faixa, true) : setDesativando(faixa))}
                    color={colors.primary}
                    accessibilityLabel={`${faixa.nome}: ${faixa.ativa ? 'ativa' : 'inativa'}`}
                  />
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={!!desativando}
        title={`Desativar "${desativando?.nome}"?`}
        message="A faixa deixa de aparecer no cadastro de turmas. As turmas que já usam continuam com ela. Você pode reativá-la depois."
        confirmLabel="Desativar"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setDesativando(null)}
        onConfirm={() => {
          const faixa = desativando;
          setDesativando(null);
          if (faixa) definirAtiva(faixa, false);
        }}
      />

      <Snackbar
        key={aviso?.id}
        visible={aviso?.area === 'faixas'}
        onDismiss={limparAviso}
        duration={3000}
        style={styles.snackbar}
      >
        {aviso?.area === 'faixas' ? aviso.mensagem : ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  back: {
    margin: 0,
  },
  title: {
    fontFamily: fonts.nunitoSemiBold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.black,
  },
  subtitle: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    color: colors.subtext,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  explicacao: {
    fontFamily: fonts.interRegular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.subtext,
  },
  nova: {
    alignSelf: 'flex-start',
    marginTop: 14,
    borderRadius: 30,
  },
  novaLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  erro: {
    marginTop: 12,
    alignItems: 'center',
  },
  card: {
    marginTop: 16,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: colors.white,
    boxShadow: `0 4px 16px ${colors.shadow}`,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 64,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  ultima: {
    borderBottomWidth: 0,
  },
  info: {
    flex: 1,
    paddingVertical: 4,
  },
  inativa: {
    opacity: 0.5,
  },
  editar: {
    margin: 0,
  },
  pressed: {
    opacity: 0.6,
  },
  nome: {
    fontFamily: fonts.interMedium,
    fontSize: 16,
    color: colors.black,
  },
  detalhe: {
    marginTop: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  vazio: {
    paddingVertical: 28,
    textAlign: 'center',
    fontFamily: fonts.interRegular,
    fontSize: 14,
    color: colors.subtext,
  },
  snackbar: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
});
