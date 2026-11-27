import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, HelperText, IconButton, Snackbar, Switch, Text } from 'react-native-paper';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { sairDoFormulario } from '@/components/FormScreen';
import { TipoDespesaDialog } from '@/components/TipoDespesaDialog';
import { useEscola } from '@/data/EscolaContext';
import type { TipoDespesa } from '@/data/gastos';
import { colors, fonts } from '@/theme';

const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${n} ${n === 1 ? singular : pluralForm}`;

/**
 * Perfil → Cadastros especiais → Tipos de despesa (regras em `src/data/gastos.ts`): lista,
 * cadastrar/editar (pop-up), ativar/inativar. Os ativos aparecem no "Tipo da conta" dos gastos.
 */
export default function TiposDespesaScreen() {
  const insets = useSafeAreaInsets();
  const {
    tiposDespesa,
    carregandoRelatorio,
    erroRelatorio,
    recarregarCadastros,
    definirTipoDespesaAtivo,
    aviso,
    avisar,
    limparAviso,
  } = useEscola();
  // null = fechado; 'novo' = cadastrar; TipoDespesa = editar.
  const [dialogo, setDialogo] = useState<TipoDespesa | 'novo' | null>(null);
  const [inativando, setInativando] = useState<TipoDespesa | null>(null);
  const [alterando, setAlterando] = useState<string | null>(null);

  const ativos = tiposDespesa.filter((t) => t.ativo).length;

  const definirAtivo = async (tipo: TipoDespesa, ativo: boolean) => {
    setAlterando(tipo.id);
    const r = await definirTipoDespesaAtivo(tipo.id, ativo);
    setAlterando(null);
    avisar('tipos', r.ok ? `"${tipo.nome}" ${ativo ? 'reativado' : 'inativado'}.` : r.erro);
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
            Tipos de despesa
          </Text>
          <Text style={styles.subtitle}>
            {carregandoRelatorio
              ? 'Carregando…'
              : `${plural(tiposDespesa.length, 'tipo')} · ${plural(ativos, 'ativo')}`}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.explicacao}>
          Os tipos ativos aparecem no campo “Categoria” ao lançar um gasto em Relatórios → Gastos.
        </Text>

        <Button
          mode="contained"
          icon="plus"
          onPress={() => setDialogo('novo')}
          buttonColor={colors.primary}
          textColor={colors.white}
          style={styles.novo}
          labelStyle={styles.novoLabel}
        >
          Novo tipo de despesa
        </Button>

        {erroRelatorio ? (
          <View style={styles.erro}>
            <HelperText type="error" visible>
              {erroRelatorio}
            </HelperText>
            <Button onPress={recarregarCadastros} textColor={colors.primary}>
              Tentar de novo
            </Button>
          </View>
        ) : null}

        <View style={styles.card}>
          {tiposDespesa.length === 0 ? (
            <Text style={styles.vazio}>{carregandoRelatorio ? 'Carregando tipos…' : 'Nenhum tipo cadastrado.'}</Text>
          ) : (
            tiposDespesa.map((tipo, i) => (
              <View key={tipo.id} style={[styles.linha, i === tiposDespesa.length - 1 && styles.ultima]}>
                <Pressable
                  onPress={() => setDialogo(tipo)}
                  accessibilityRole="button"
                  accessibilityLabel={tipo.nome}
                  accessibilityHint="Abre a edição do tipo"
                  style={({ pressed }) => [styles.info, !tipo.ativo && styles.inativo, pressed && styles.pressed]}
                >
                  <Text style={styles.nome} numberOfLines={1}>
                    {tipo.nome}
                  </Text>
                  <Text style={styles.detalhe}>{tipo.ativo ? 'Ativo · aparece nos gastos' : 'Inativo'}</Text>
                </Pressable>
                <IconButton
                  icon="pencil-outline"
                  size={20}
                  iconColor={colors.primary}
                  onPress={() => setDialogo(tipo)}
                  accessibilityLabel={`Editar ${tipo.nome}`}
                  style={styles.editar}
                />
                <Switch
                  value={tipo.ativo}
                  disabled={alterando === tipo.id}
                  onValueChange={(ativo) => (ativo ? definirAtivo(tipo, true) : setInativando(tipo))}
                  color={colors.primary}
                  accessibilityLabel={`${tipo.nome}: ${tipo.ativo ? 'ativo' : 'inativo'}`}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {dialogo ? (
        <TipoDespesaDialog
          tipo={dialogo === 'novo' ? undefined : dialogo}
          onDismiss={() => setDialogo(null)}
          onSalvo={(mensagem) => {
            setDialogo(null);
            avisar('tipos', mensagem);
          }}
        />
      ) : null}

      <ConfirmDialog
        visible={!!inativando}
        title={`Inativar "${inativando?.nome}"?`}
        message="O tipo deixa de aparecer ao lançar gastos. Os gastos já lançados com ele continuam iguais. Você pode reativá-lo depois."
        confirmLabel="Inativar"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setInativando(null)}
        onConfirm={() => {
          const tipo = inativando;
          setInativando(null);
          if (tipo) definirAtivo(tipo, false);
        }}
      />

      <Snackbar
        key={aviso?.id}
        visible={aviso?.area === 'tipos'}
        onDismiss={limparAviso}
        duration={3000}
        style={styles.snackbar}
      >
        {aviso?.area === 'tipos' ? aviso.mensagem : ''}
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
  novo: {
    alignSelf: 'flex-start',
    marginTop: 14,
    borderRadius: 30,
  },
  novoLabel: {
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
  inativo: {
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
