import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { HelperText } from 'react-native-paper';

import { AlunoSelector } from '@/components/AlunoSelector';
import { FilterChips } from '@/components/FilterChips';
import { FormField } from '@/components/FormField';
import { FormScreen, FormStep, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TransferirAlunoDialog } from '@/components/TransferirAlunoDialog';
import { useEscola } from '@/data/EscolaContext';
import { NOME_TURMA_MAX, descricaoIdade, mesmoNome, type Aluno, type Turma } from '@/data/turmas';
import { colors } from '@/theme';

type TurmaFormProps = {
  /** Turma a editar. Sem ela, o formulário cadastra uma nova turma. */
  turma?: Turma;
};

/**
 * Cadastro/edição de turma em 3 etapas:
 * 1) nome, 2) faixa etária (cadastradas no Perfil) e, só depois das duas, 3) vínculo
 * (opcional) com alunos. Grava no Supabase (regras em `src/data/turmas.ts`).
 */
export function TurmaForm({ turma }: TurmaFormProps) {
  const { turmas, alunos, faixas, criarTurma, atualizarTurma, definirAlunos, transferirAluno, avisar } = useEscola();

  // Alunos da turma ao abrir o formulário.
  const [alunosIniciais] = useState<string[]>(() =>
    turma ? alunos.filter((a) => a.ativo && a.turmaId === turma.id).map((a) => a.id) : [],
  );

  const [nome, setNome] = useState(turma?.nome ?? '');
  const [faixa, setFaixa] = useState<string | null>(turma?.faixaEtariaId ?? null);
  const [selecionados, setSelecionados] = useState<string[]>(alunosIniciais);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [transferindo, setTransferindo] = useState<Aluno | null>(null);
  /** Transferências confirmadas no pop-up e ainda não gravadas: id do aluno → turma de destino. */
  const [pendentes, setPendentes] = useState<Record<string, string>>({});
  const nTransferencias = Object.keys(pendentes).length;

  // O aluno com transferência pendente já aparece fora da turma (desmarcado).
  const escolherDestino = (alunoId: string, destino: string) => {
    setPendentes((p) => ({ ...p, [alunoId]: destino }));
    setSelecionados((ids) => ids.filter((id) => id !== alunoId));
    setTransferindo(null);
  };
  // Marcar de novo um aluno com transferência pendente cancela a transferência.
  const alterarSelecionados = (ids: string[]) => {
    setSelecionados(ids);
    setPendentes((p) => Object.fromEntries(Object.entries(p).filter(([id]) => !ids.includes(id))));
  };
  const nomeDaTurma = (id: string) => turmas.find((t) => t.id === id)?.nome ?? 'outra turma';

  // Faixas ativas + a faixa atual da turma, mesmo se tiver sido desativada.
  const opcoesFaixa = faixas
    .filter((f) => f.ativa || f.id === turma?.faixaEtariaId)
    .map((f) => ({
      value: f.id,
      label: f.ativa ? f.nome : `${f.nome} (inativa)`,
      caption: descricaoIdade(f) || undefined,
    }));

  const nomeLimpo = nome.trim();
  const nomeDuplicado = turmas.some((t) => t.id !== turma?.id && mesmoNome(t.nome, nomeLimpo));
  const nomeOk = nomeLimpo.length > 0 && !nomeDuplicado;
  const podeVincular = nomeOk && faixa !== null;

  const alterado =
    nome !== (turma?.nome ?? '') ||
    faixa !== (turma?.faixaEtariaId ?? null) ||
    selecionados.length !== alunosIniciais.length ||
    selecionados.some((id) => !alunosIniciais.includes(id)) ||
    nTransferencias > 0;

  const salvar = async () => {
    if (!podeVincular || !faixa || salvando) return;
    setErro(null);
    setSalvando(true);
    const dados = { nome: nomeLimpo, faixaEtariaId: faixa };
    if (turma) {
      const resultado = await atualizarTurma(turma.id, dados);
      if (!resultado.ok) {
        setSalvando(false);
        return setErro(resultado.erro);
      }
      // Só agora as transferências confirmadas no pop-up vão para o banco (antes do vínculo,
      // senão o aluno seria desvinculado e depois "vinculado" à outra turma).
      for (const [alunoId, destino] of Object.entries(pendentes)) {
        const transferencia = await transferirAluno(alunoId, destino);
        if (!transferencia.ok) {
          setSalvando(false);
          const nomeAluno = alunos.find((a) => a.id === alunoId)?.nome ?? 'aluno';
          return setErro(`Turma salva, mas "${nomeAluno}" não foi transferido. ${transferencia.erro}`);
        }
        setPendentes((p) => Object.fromEntries(Object.entries(p).filter(([id]) => id !== alunoId)));
      }
      const vinculo = await definirAlunos(turma.id, selecionados);
      setSalvando(false);
      if (!vinculo.ok) return setErro(vinculo.erro);
      avisar(
        'turmas',
        nTransferencias > 0
          ? `Turma "${nomeLimpo}" atualizada. ${nTransferencias} aluno${nTransferencias > 1 ? 's transferidos' : ' transferido'}.`
          : `Turma "${nomeLimpo}" atualizada.`,
      );
    } else {
      const resultado = await criarTurma(dados, selecionados);
      setSalvando(false);
      if (!resultado.ok) return setErro(resultado.erro);
      const n = selecionados.length;
      avisar(
        'turmas',
        n > 0
          ? `Turma "${nomeLimpo}" criada com ${n} aluno${n > 1 ? 's' : ''}.`
          : `Turma "${nomeLimpo}" criada. Vincule alunos quando quiser.`,
      );
    }
    sairDoFormulario('/turmas');
  };

  return (
    <FormScreen
      title={turma ? 'Editar turma' : 'Nova turma'}
      fallbackHref="/turmas"
      dirty={alterado && !salvando}
      footer={
        <PrimaryButton
          title={salvando ? 'Salvando…' : turma ? 'Salvar alterações' : 'Salvar turma'}
          width={240}
          height={48}
          disabled={!podeVincular || salvando}
          loading={salvando}
          onPress={salvar}
          labelStyle={formFieldStyles.saveLabel}
        />
      }
    >
      <FormStep numero={1} titulo="Nome da turma" concluida={nomeOk}>
        <FormField
          label="Nome da turma"
          labelStyle={formFieldStyles.hiddenLabel}
          value={nome}
          onChangeText={(v) => {
            setNome(v);
            setErro(null);
          }}
          placeholder="Ex.: Classe 5, Juniores, Casais..."
          autoCapitalize="sentences"
          maxLength={NOME_TURMA_MAX}
          height={48}
          inputTextStyle={formFieldStyles.inputText}
        />
        {nomeDuplicado ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Já existe uma turma com esse nome.
          </HelperText>
        ) : null}
      </FormStep>

      <FormStep
        numero={2}
        titulo="Faixa etária"
        subtitulo="As faixas são cadastradas em Perfil → Faixas etárias."
        concluida={faixa !== null}
      >
        {opcoesFaixa.length > 0 ? (
          <FilterChips
            layout="wrap"
            options={opcoesFaixa}
            value={faixa}
            onChange={(v) => {
              setFaixa(v);
              setErro(null);
            }}
            accessibilityLabel="Faixa etária"
          />
        ) : (
          <HelperText type="info" visible style={formFieldStyles.helper}>
            Nenhuma faixa etária ativa. Cadastre ou reative uma em Perfil → Faixas etárias.
          </HelperText>
        )}
      </FormStep>

      <FormStep
        numero={3}
        titulo="Vincular alunos"
        subtitulo="Opcional — você pode vincular depois."
        concluida={podeVincular && selecionados.length > 0}
        bloqueada={!podeVincular}
        mensagemBloqueio="Preencha o nome e a faixa etária para liberar o vínculo com alunos."
      >
        <AlunoSelector
          turmaId={turma?.id}
          selecionados={selecionados}
          onChange={alterarSelecionados}
          onTransferir={turma ? setTransferindo : undefined}
          pendentes={Object.fromEntries(Object.entries(pendentes).map(([id, destino]) => [id, nomeDaTurma(destino)]))}
        />
        {nTransferencias > 0 ? (
          <HelperText type="info" visible style={[formFieldStyles.helper, styles.pendente]} accessibilityLiveRegion="polite">
            {nTransferencias === 1
              ? '1 transferência pendente: é gravada ao tocar em “Salvar alterações”.'
              : `${nTransferencias} transferências pendentes: são gravadas ao tocar em “Salvar alterações”.`}
          </HelperText>
        ) : null}
      </FormStep>

      <TransferirAlunoDialog
        aluno={transferindo}
        onDismiss={() => setTransferindo(null)}
        destinoInicial={transferindo ? (pendentes[transferindo.id] ?? null) : null}
        // Na turma, "tirar da turma" é desmarcar o aluno.
        permitirTirar={false}
        onEscolher={(destino) => transferindo && destino && escolherDestino(transferindo.id, destino)}
      />

      {erro ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {erro}
        </HelperText>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  pendente: {
    color: colors.primary,
  },
});
