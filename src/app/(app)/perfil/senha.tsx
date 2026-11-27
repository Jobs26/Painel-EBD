import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Icon, Text } from 'react-native-paper';

import EyePassIcon from '@assets/icons/eye-pass.svg';
import { FormField } from '@/components/FormField';
import { FormScreen, FormStep, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAuth } from '@/data/AuthContext';
import { useEscola } from '@/data/EscolaContext';
import {
  CODIGO_DIGITOS,
  CODIGO_VALIDADE_MS,
  REENVIO_SEGUNDOS,
  REQUISITOS_SENHA,
  mascararEmail,
  novaSenhaValida,
} from '@/data/senha';
import { colors, fonts } from '@/theme';

/**
 * Alterar senha em 3 etapas (regra completa em `src/data/senha.ts`), pelo Supabase Auth:
 * 1) enviar código ao e-mail, 2) conferir o código, 3) senha atual + nova senha.
 */
export default function AlterarSenhaScreen() {
  const { usuario, session, enviarCodigoSenha, conferirCodigoSenha, alterarSenha } = useAuth();
  const { avisar } = useEscola();
  const emailMascarado = mascararEmail(usuario?.email ?? session?.user.email ?? '');

  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);

  const [codigo, setCodigo] = useState('');
  const [conferindo, setConferindo] = useState(false);
  const [erroCodigo, setErroCodigo] = useState<string | null>(null);
  const [confirmado, setConfirmado] = useState(false);

  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erroAtual, setErroAtual] = useState<string | null>(null);
  const [erroNova, setErroNova] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [tentouSalvar, setTentouSalvar] = useState(false);

  // Contagem regressiva para liberar o reenvio do código.
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviarCodigo = async () => {
    if (enviando || espera > 0) return;
    setEnviando(true);
    setErroEnvio(null);
    const r = await enviarCodigoSenha();
    setEnviando(false);
    if (!r.ok) {
      setErroEnvio(r.erro);
      return;
    }
    setEnviado(true);
    setEspera(REENVIO_SEGUNDOS);
    setCodigo('');
    setErroCodigo(null);
  };

  /** O código não vale mais (vencido, bloqueado ou recusado na troca): volta para a etapa 1. */
  const pedirOutroCodigo = (mensagem: string) => {
    setEnviado(false);
    setConfirmado(false);
    setCodigo('');
    setErroCodigo(mensagem);
  };

  const confirmarCodigo = async () => {
    if (!enviado || conferindo) return;
    setConferindo(true);
    const r = await conferirCodigoSenha(codigo);
    setConferindo(false);
    if (r.ok) {
      setConfirmado(true);
      setErroCodigo(null);
      return;
    }
    if ('pedirOutro' in r && r.pedirOutro) pedirOutroCodigo(r.erro);
    else setErroCodigo(r.erro);
  };

  const novaOk = novaSenhaValida(nova, atual);
  const confirmacaoOk = confirmacao.length > 0 && confirmacao === nova;
  const alterado = enviado || confirmado || atual !== '' || nova !== '' || confirmacao !== '';

  const salvar = async () => {
    setTentouSalvar(true);
    setErroGeral(null);
    if (!confirmado || salvando) return;
    if (!atual) {
      setErroAtual('Informe a senha atual.');
      return;
    }
    if (!novaOk || !confirmacaoOk) return;
    setSalvando(true);
    const r = await alterarSenha({ atual, nova, codigo });
    setSalvando(false);
    if (r.ok) {
      avisar('perfil', 'Senha alterada com sucesso.');
      sairDoFormulario('/perfil');
      return;
    }
    if (r.campo === 'atual') setErroAtual(r.erro);
    else if (r.campo === 'nova') setErroNova(r.erro);
    else if (r.campo === 'codigo') pedirOutroCodigo(r.erro);
    else setErroGeral(r.erro);
  };

  const campoSenha = {
    height: 48,
    labelStyle: formFieldStyles.label,
    labelPaddingLeft: 4,
    labelGap: 6,
    inputTextStyle: formFieldStyles.inputText,
    password: true,
    eyeIcon: EyePassIcon,
    placeholder: '●●●●●●●●',
  };

  const rotuloEnvio = enviando
    ? 'Enviando…'
    : espera > 0
      ? `${enviado ? 'Reenviar' : 'Enviar novo'} código em ${espera} s`
      : enviado
        ? 'Reenviar código'
        : erroCodigo
          ? 'Enviar novo código'
          : 'Enviar código';

  return (
    <FormScreen
      title="Alterar senha"
      subtitle="Confirmação por código no e-mail"
      fallbackHref="/perfil"
      dirty={alterado && !salvando}
      footer={
        <PrimaryButton
          title={salvando ? 'Salvando…' : 'Alterar senha'}
          width={240}
          height={48}
          onPress={salvar}
          disabled={!confirmado || salvando}
          labelStyle={formFieldStyles.saveLabel}
        />
      }
    >
      <FormStep numero={1} titulo="Código no e-mail" concluida={enviado || confirmado}>
        {confirmado ? (
          <Linha icon="email-check-outline" cor={colors.presence} texto={`E-mail ${emailMascarado} confirmado.`} />
        ) : enviado ? (
          <>
            <Text style={styles.texto}>
              Enviamos um código de {CODIGO_DIGITOS} dígitos para <Text style={styles.destaque}>{emailMascarado}</Text>.
              Ele vale por {CODIGO_VALIDADE_MS / 60000} minutos. Não chegou? Veja também a caixa de spam.
            </Text>
            <Button
              mode="text"
              icon="email-sync-outline"
              onPress={enviarCodigo}
              disabled={espera > 0 || enviando}
              loading={enviando}
              textColor={colors.primary}
              labelStyle={styles.botaoLabel}
              style={styles.reenviar}
            >
              {rotuloEnvio}
            </Button>
          </>
        ) : (
          <>
            <Text style={styles.texto}>
              Para sua segurança, vamos enviar um código de {CODIGO_DIGITOS} dígitos para{' '}
              <Text style={styles.destaque}>{emailMascarado}</Text>.
            </Text>
            <Button
              mode="outlined"
              icon="email-fast-outline"
              onPress={enviarCodigo}
              disabled={espera > 0 || enviando}
              loading={enviando}
              textColor={colors.primary}
              style={styles.botao}
              labelStyle={styles.botaoLabel}
            >
              {rotuloEnvio}
            </Button>
          </>
        )}
        {erroEnvio ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {erroEnvio}
          </HelperText>
        ) : null}
      </FormStep>

      <FormStep
        numero={2}
        titulo="Confirmar código"
        concluida={confirmado}
        bloqueada={!enviado && !confirmado}
        mensagemBloqueio={erroCodigo ?? 'Peça o código no e-mail para liberar esta etapa.'}
      >
        {confirmado ? (
          <Linha icon="check-circle-outline" cor={colors.presence} texto="Código confirmado." />
        ) : (
          <>
            <FormField
              label="Código de confirmação"
              labelStyle={formFieldStyles.hiddenLabel}
              value={codigo}
              onChangeText={(v) => {
                setCodigo(v.replace(/\D/g, '').slice(0, CODIGO_DIGITOS));
                setErroCodigo(null);
              }}
              placeholder="000000"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={CODIGO_DIGITOS}
              height={52}
              inputTextStyle={styles.codigo}
              error={!!erroCodigo}
              editable={!conferindo}
            />
            {erroCodigo ? (
              <HelperText type="error" visible style={formFieldStyles.helper}>
                {erroCodigo}
              </HelperText>
            ) : null}
            <Button
              mode="contained"
              onPress={confirmarCodigo}
              disabled={codigo.length < CODIGO_DIGITOS || conferindo}
              loading={conferindo}
              buttonColor={colors.primary}
              textColor={colors.white}
              style={styles.botao}
              labelStyle={styles.botaoLabel}
            >
              {conferindo ? 'Conferindo…' : 'Confirmar código'}
            </Button>
          </>
        )}
      </FormStep>

      <FormStep
        numero={3}
        titulo="Nova senha"
        concluida={confirmado && !!atual && novaOk && confirmacaoOk}
        bloqueada={!confirmado}
        mensagemBloqueio="Confirme o código enviado ao e-mail para liberar a troca de senha."
      >
        <FormField
          {...campoSenha}
          label="Senha atual"
          value={atual}
          onChangeText={(v) => {
            setAtual(v);
            setErroAtual(null);
          }}
          autoComplete="current-password"
          error={!!erroAtual}
          editable={!salvando}
        />
        {erroAtual ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {erroAtual}
          </HelperText>
        ) : null}

        <FormField
          {...campoSenha}
          label="Nova senha"
          value={nova}
          onChangeText={(v) => {
            setNova(v);
            setErroNova(null);
          }}
          autoComplete="new-password"
          error={(tentouSalvar && !novaOk) || !!erroNova}
          editable={!salvando}
        />
        <View style={styles.requisitos}>
          {REQUISITOS_SENHA.map((r) => {
            const ok = r.ok(nova, atual);
            return (
              <View key={r.id} style={styles.requisito} accessible accessibilityLabel={`${r.label}: ${ok ? 'ok' : 'pendente'}`}>
                <Icon
                  source={ok ? 'check-circle' : 'circle-outline'}
                  size={16}
                  color={ok ? colors.presence : tentouSalvar ? colors.expense : colors.subtext}
                />
                <Text style={[styles.requisitoTexto, ok && styles.requisitoOk]}>{r.label}</Text>
              </View>
            );
          })}
        </View>
        {erroNova ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {erroNova}
          </HelperText>
        ) : null}

        <FormField
          {...campoSenha}
          label="Confirmar nova senha"
          value={confirmacao}
          onChangeText={setConfirmacao}
          autoComplete="new-password"
          error={confirmacao.length > 0 && !confirmacaoOk}
          editable={!salvando}
        />
        {(confirmacao.length > 0 || tentouSalvar) && !confirmacaoOk ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {confirmacao.length === 0 ? 'Repita a nova senha.' : 'As senhas não coincidem.'}
          </HelperText>
        ) : null}
        {erroGeral ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {erroGeral}
          </HelperText>
        ) : null}
      </FormStep>
    </FormScreen>
  );
}

function Linha({ icon, cor, texto }: { icon: string; cor: string; texto: string }) {
  return (
    <View style={styles.linha}>
      <Icon source={icon} size={20} color={cor} />
      <Text style={[styles.texto, { color: cor }]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  texto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.subtext,
  },
  destaque: {
    fontFamily: fonts.interSemiBold,
    color: colors.black,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  botao: {
    alignSelf: 'center',
    borderRadius: 30,
    borderColor: colors.primary,
  },
  botaoLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  reenviar: {
    alignSelf: 'center',
    marginTop: -6,
  },
  codigo: {
    fontFamily: fonts.nunitoBold,
    fontSize: 22,
    letterSpacing: 8,
    textAlign: 'center',
  },
  requisitos: {
    gap: 4,
    marginTop: -6,
    paddingLeft: 4,
  },
  requisito: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  requisitoTexto: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  requisitoOk: {
    color: colors.presence,
  },
});
