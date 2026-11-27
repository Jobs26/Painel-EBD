import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Icon, Text } from 'react-native-paper';

import PeopleGroupIcon from '@assets/icons/people-group-sm.svg';
import { FormField } from '@/components/FormField';
import { FormScreen, FormStep, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TransferirAlunoDialog } from '@/components/TransferirAlunoDialog';
import { TurmaPicker } from '@/components/TurmaPicker';
import { useEscola } from '@/data/EscolaContext';
import { IDADE_MAXIMA, descricaoIdade, type Aluno, type Transferencia } from '@/data/turmas';
import { colors, fonts } from '@/theme';
import { calcularIdade, maskDate, maskPhone, parseDate } from '@/utils/masks';

type AlunoFormProps = {
  /** Aluno a editar. Sem ele, o formulário cadastra um novo aluno. */
  aluno?: Aluno;
};

/**
 * Cadastro/edição de aluno em 3 etapas:
 * 1) nome, 2) idade, telefone e nascimento e, só com nome + idade, 3) turma.
 * No cadastro a etapa 3 escolhe uma turma ATIVA (opcional). Na edição a turma muda pelo botão
 * "Transferir aluno": o "Confirmar" do pop-up só deixa a transferência pendente, e ela é
 * gravada junto com os dados ao tocar em "Salvar alterações" (regras em `src/data/turmas.ts`).
 */
export function AlunoForm({ aluno }: AlunoFormProps) {
  const { turmas, criarAluno, atualizarAluno, transferirAluno, removerDaTurma, avisar } = useEscola();

  const inicial = {
    nome: aluno?.nome ?? '',
    idade: aluno?.idade != null ? String(aluno.idade) : '',
    telefone: aluno?.telefone ?? '',
    nascimento: aluno?.nascimento ?? '',
    turmaId: aluno?.turmaId ?? null,
  };

  const [nome, setNome] = useState(inicial.nome);
  const [idade, setIdade] = useState(inicial.idade);
  const [telefone, setTelefone] = useState(inicial.telefone);
  const [nascimento, setNascimento] = useState(inicial.nascimento);
  const [turmaId, setTurmaId] = useState<string | null>(inicial.turmaId);
  /** Edição: transferência confirmada no pop-up e ainda não gravada (`undefined` = nenhuma; `null` = tirar da turma). */
  const [novaTurma, setNovaTurma] = useState<string | null | undefined>(undefined);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const nomeLimpo = nome.trim();
  const nomeOk = nomeLimpo.length > 0;

  const idadeNumero = idade === '' ? null : Number(idade);
  const idadeInvalida = idadeNumero !== null && (!Number.isInteger(idadeNumero) || idadeNumero > IDADE_MAXIMA);
  const idadeOk = idadeNumero !== null && !idadeInvalida;

  const digitosNascimento = nascimento.replace(/\D/g, '').length;
  const dataNascimento = parseDate(nascimento);
  const nascimentoInvalido = digitosNascimento > 0 && !dataNascimento;
  const digitosTelefone = telefone.replace(/\D/g, '').length;
  const telefoneIncompleto = digitosTelefone > 0 && digitosTelefone < 10;

  const podeVincular = nomeOk && idadeOk;

  const dadosAlterados =
    nome !== inicial.nome || idade !== inicial.idade || telefone !== inicial.telefone || nascimento !== inicial.nascimento;
  const alterado = dadosAlterados || (aluno ? novaTurma !== undefined : turmaId !== inicial.turmaId);

  const alterarNascimento = (texto: string) => {
    const masked = maskDate(texto);
    setNascimento(masked);
    const data = parseDate(masked);
    // A idade é preenchida automaticamente a partir da data de nascimento.
    if (data) setIdade(String(calcularIdade(data)));
  };

  const salvar = async () => {
    if (salvando) return;
    setTentouSalvar(true);
    setErro(null);
    if (!nomeOk || idadeInvalida || nascimentoInvalido || telefoneIncompleto) return;

    const dados = {
      nome: nomeLimpo,
      idade: idadeNumero,
      telefone,
      nascimento: dataNascimento ? nascimento : '',
    };
    // Sem nome e idade o vínculo fica bloqueado, então não salva turma.
    const turmaDoCadastro = podeVincular ? turmaId : null;
    const nomeTurma = turmas.find((t) => t.id === turmaDoCadastro)?.nome;

    setSalvando(true);
    if (!aluno) {
      const resultado = await criarAluno(dados, turmaDoCadastro);
      setSalvando(false);
      if (!resultado.ok) return setErro(resultado.erro);
      avisar('alunos', nomeTurma ? `"${nomeLimpo}" cadastrado na ${nomeTurma}.` : `"${nomeLimpo}" cadastrado.`);
      return sairDoFormulario('/alunos');
    }

    // Edição: primeiro os dados (PUT), depois a transferência pendente (PATCH .../transfer).
    if (dadosAlterados) {
      const resultado = await atualizarAluno(aluno.id, dados);
      if (!resultado.ok) {
        setSalvando(false);
        return setErro(resultado.erro);
      }
    }
    if (novaTurma !== undefined) {
      const resultado = novaTurma ? await transferirAluno(aluno.id, novaTurma) : await removerDaTurma(aluno.id);
      if (!resultado.ok) {
        setSalvando(false);
        return setErro(dadosAlterados ? `Dados salvos, mas a transferência não foi gravada. ${resultado.erro}` : resultado.erro);
      }
    }
    setSalvando(false);
    avisar(
      'alunos',
      novaTurma === undefined
        ? `Dados de "${nomeLimpo}" atualizados.`
        : novaTurma
          ? `"${nomeLimpo}" transferido para ${turmas.find((t) => t.id === novaTurma)?.nome ?? 'a nova turma'}.`
          : `"${nomeLimpo}" saiu da turma e ficou sem turma.`,
    );
    sairDoFormulario('/alunos');
  };

  const campo = {
    height: 48,
    labelStyle: formFieldStyles.label,
    labelPaddingLeft: 4,
    labelGap: 6,
    inputTextStyle: formFieldStyles.inputText,
  };

  return (
    <FormScreen
      title={aluno ? 'Editar aluno' : 'Novo aluno'}
      fallbackHref="/alunos"
      dirty={alterado && !salvando}
      footer={
        <PrimaryButton
          title={salvando ? 'Salvando…' : aluno ? 'Salvar alterações' : 'Salvar'}
          width={240}
          height={48}
          loading={salvando}
          disabled={salvando}
          onPress={salvar}
          labelStyle={formFieldStyles.saveLabel}
        />
      }
    >
      <FormStep numero={1} titulo="Nome do aluno" concluida={nomeOk}>
        <FormField
          label="Nome do aluno"
          labelStyle={formFieldStyles.hiddenLabel}
          value={nome}
          onChangeText={setNome}
          placeholder="Nome completo"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          height={48}
          inputTextStyle={formFieldStyles.inputText}
          error={tentouSalvar && !nomeOk}
        />
        {tentouSalvar && !nomeOk ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Nome não cadastrado.
          </HelperText>
        ) : null}
      </FormStep>

      <FormStep numero={2} titulo="Dados pessoais" subtitulo="A idade é calculada pela data de nascimento." concluida={idadeOk}>
        <View style={styles.row}>
          <FormField
            {...campo}
            containerStyle={styles.nascimento}
            label="Data de nascimento"
            value={nascimento}
            onChangeText={alterarNascimento}
            placeholder="DD / MM / AAAA"
            keyboardType="number-pad"
            error={nascimentoInvalido && digitosNascimento === 8}
          />
          <FormField
            {...campo}
            containerStyle={styles.idade}
            label="Idade"
            value={idade}
            onChangeText={(v) => setIdade(v.replace(/\D/g, '').slice(0, 3))}
            placeholder="Anos"
            keyboardType="number-pad"
            maxLength={3}
            error={idadeInvalida}
          />
        </View>
        {nascimentoInvalido && (digitosNascimento === 8 || tentouSalvar) ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Data de nascimento inválida.
          </HelperText>
        ) : null}
        {idadeInvalida ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Informe uma idade entre 0 e {IDADE_MAXIMA} anos.
          </HelperText>
        ) : null}
        <FormField
          {...campo}
          label="Telefone"
          value={telefone}
          onChangeText={(v) => setTelefone(maskPhone(v))}
          placeholder="(11) 91234-5678"
          keyboardType="phone-pad"
          autoComplete="tel"
          error={tentouSalvar && telefoneIncompleto}
        />
        {tentouSalvar && telefoneIncompleto ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Telefone incompleto.
          </HelperText>
        ) : null}
      </FormStep>

      {aluno ? (
        <FormStep
          numero={3}
          titulo="Turma"
          subtitulo="Para trocar de turma, use “Transferir aluno”."
          concluida={(novaTurma === undefined ? aluno.turmaId : novaTurma) !== null}
        >
          <TurmaDoAluno aluno={aluno} novaTurma={novaTurma} onNovaTurma={setNovaTurma} />
        </FormStep>
      ) : (
        <FormStep
          numero={3}
          titulo="Vincular turma"
          subtitulo="Opcional — só turmas ativas. Você pode vincular depois."
          concluida={podeVincular && turmaId !== null}
          bloqueada={!podeVincular}
          mensagemBloqueio="Preencha o nome e a idade para liberar o vínculo com uma turma."
        >
          <TurmaPicker value={turmaId} onChange={setTurmaId} idade={idadeOk ? idadeNumero : null} />
        </FormStep>
      )}

      {erro ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {erro}
        </HelperText>
      ) : null}
    </FormScreen>
  );
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const dataCurta = (iso: string) => {
  const d = new Date(iso);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/**
 * Edição: turma atual, botão "Transferir aluno" e histórico. A transferência confirmada fica
 * pendente (`novaTurma`) e só vai para o banco no "Salvar alterações" do formulário.
 */
function TurmaDoAluno({
  aluno,
  novaTurma,
  onNovaTurma,
}: {
  aluno: Aluno;
  novaTurma: string | null | undefined;
  onNovaTurma: (turmaId: string | null | undefined) => void;
}) {
  const { turmas, faixas, historicoDoAluno } = useEscola();
  const [transferindo, setTransferindo] = useState(false);
  const chave = `${aluno.id}|${aluno.turmaId}`;
  const [historico, setHistorico] = useState<{ chave: string; itens: Transferencia[] | null } | null>(null);

  // Recarrega o histórico quando a turma muda (depois de uma transferência).
  useEffect(() => {
    let ativo = true;
    historicoDoAluno(aluno.id).then((itens) => {
      if (ativo) setHistorico({ chave, itens });
    });
    return () => {
      ativo = false;
    };
  }, [aluno.id, chave, historicoDoAluno]);

  const turma = aluno.turmaId ? turmas.find((t) => t.id === aluno.turmaId) : undefined;
  const faixa = turma ? faixas.find((f) => f.id === turma.faixaEtariaId) : undefined;
  const nomeTurma = (id: string) => turmas.find((t) => t.id === id)?.nome ?? 'turma';
  const descricao = (t: Transferencia) =>
    !t.origemId && t.destinoId
      ? `Entrou na ${nomeTurma(t.destinoId)}`
      : t.origemId && !t.destinoId
        ? `Saiu da ${nomeTurma(t.origemId)} (ficou sem turma)`
        : `Transferido de ${nomeTurma(t.origemId ?? '')} para ${nomeTurma(t.destinoId ?? '')}`;

  const itens = historico?.chave === chave ? historico.itens : undefined;

  return (
    <View style={styles.turmaBloco}>
      <View style={styles.turmaCard}>
        <PeopleGroupIcon />
        <View style={styles.turmaInfo}>
          <Text style={styles.turmaNome} numberOfLines={1}>
            {turma ? turma.nome : 'Sem turma'}
          </Text>
          <Text style={styles.turmaDetalhe} numberOfLines={1}>
            {turma
              ? `${faixa?.nome ?? 'Sem faixa'}${faixa && descricaoIdade(faixa) ? ` (${descricaoIdade(faixa)})` : ''}${turma.ativa ? '' : ' · Turma inativa'}`
              : 'Ainda não vinculado a nenhuma turma'}
          </Text>
        </View>
      </View>

      {novaTurma !== undefined ? (
        <View style={styles.pendente} accessibilityLiveRegion="polite">
          <Icon source="clock-outline" size={18} color={colors.primary} />
          <View style={styles.turmaInfo}>
            <Text style={styles.pendenteTitulo}>
              {novaTurma
                ? `Transferência para ${turmas.find((t) => t.id === novaTurma)?.nome ?? 'nova turma'}`
                : 'Sair da turma (ficar sem turma)'}
            </Text>
            <Text style={styles.pendenteTexto}>Pendente: é gravada ao tocar em “Salvar alterações”.</Text>
          </View>
          <Button
            compact
            onPress={() => onNovaTurma(undefined)}
            textColor={colors.expense}
            labelStyle={styles.desfazerLabel}
            accessibilityLabel="Desfazer transferência pendente"
          >
            Desfazer
          </Button>
        </View>
      ) : null}

      <Button
        mode="outlined"
        icon="swap-horizontal"
        onPress={() => setTransferindo(true)}
        disabled={!aluno.ativo}
        textColor={colors.primary}
        style={styles.transferir}
        labelStyle={styles.transferirLabel}
      >
        {aluno.turmaId ? 'Transferir aluno' : 'Vincular a uma turma'}
      </Button>
      {!aluno.ativo ? (
        <HelperText type="info" visible style={formFieldStyles.helper}>
          Aluno desativado: reative na lista de alunos para transferir.
        </HelperText>
      ) : null}

      <Text style={styles.historicoTitulo}>Histórico de turmas</Text>
      {itens === undefined ? (
        <Text style={styles.historicoVazio}>Carregando…</Text>
      ) : itens === null ? (
        <Text style={styles.historicoVazio}>Não foi possível carregar o histórico.</Text>
      ) : itens.length === 0 ? (
        <Text style={styles.historicoVazio}>Nenhuma movimentação ainda.</Text>
      ) : (
        itens.slice(0, 6).map((t) => (
          <Text key={t.id} style={styles.historicoItem}>
            <Text style={styles.historicoData}>{dataCurta(t.em)}</Text> · {descricao(t)}
          </Text>
        ))
      )}

      <TransferirAlunoDialog
        aluno={transferindo ? aluno : null}
        onDismiss={() => setTransferindo(false)}
        destinoInicial={novaTurma ?? null}
        onEscolher={(destino) => {
          setTransferindo(false);
          // Voltar para a turma atual = sem transferência.
          onNovaTurma(destino === aluno.turmaId ? undefined : destino);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  turmaBloco: {
    gap: 8,
  },
  turmaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.fieldBackground,
  },
  turmaInfo: {
    flex: 1,
  },
  turmaNome: {
    fontFamily: fonts.interMedium,
    fontSize: 16,
    color: colors.textPrimary,
  },
  turmaDetalhe: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  transferir: {
    alignSelf: 'flex-start',
    borderRadius: 30,
    borderColor: colors.primary,
  },
  transferirLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
  pendente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.navActive,
  },
  pendenteTitulo: {
    fontFamily: fonts.interMedium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  pendenteTexto: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  desfazerLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
  historicoTitulo: {
    marginTop: 6,
    fontFamily: fonts.interMedium,
    fontSize: 13,
    color: colors.label,
  },
  historicoVazio: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    color: colors.subtext,
  },
  historicoItem: {
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.subtext,
  },
  historicoData: {
    fontFamily: fonts.interMedium,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  nascimento: {
    flex: 1.6,
  },
  idade: {
    flex: 1,
  },
});
