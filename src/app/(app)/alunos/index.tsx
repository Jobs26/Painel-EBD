import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Snackbar } from 'react-native-paper';

import { Avatar } from '@/components/Avatar';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FilterChips, type ChipOption } from '@/components/FilterChips';
import { ListScreenHeader } from '@/components/ListScreenHeader';
import { ListRow, ListTable } from '@/components/ListTable';
import { TransferirAlunoDialog } from '@/components/TransferirAlunoDialog';
import { useEscola } from '@/data/EscolaContext';
import type { Aluno } from '@/data/turmas';
import { colors } from '@/theme';

const TODOS = 'todos';
const SEM_TURMA = 'sem-turma';

const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${n} ${n === 1 ? singular : pluralForm}`;

/** Tela "Cadastro de alunos" — mesmo padrão da tela de turmas. */
export default function AlunosScreen() {
  const insets = useSafeAreaInsets();
  const { alunos, turmas, carregandoCadastros, definirAlunoAtivo, buscarAlunos, aviso, avisar, limparAviso } =
    useEscola();

  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<string>(TODOS);
  const [confirmarNovo, setConfirmarNovo] = useState(false);
  const [desativando, setDesativando] = useState<Aluno | null>(null);
  /** Aluno SEM turma sendo vinculado pelo ícone da lista. */
  const [vinculando, setVinculando] = useState<Aluno | null>(null);
  // Resultado da busca no servidor (GET /students?search=&class_id=) para o termo + filtro atuais.
  const [resultadoBusca, setResultadoBusca] = useState<{ chave: string; ids: Set<string> | null } | null>(null);

  const turmaPorId = useMemo(() => new Map(turmas.map((t) => [t.id, t])), [turmas]);

  // Filtro por turma: todos, sem turma ou uma das turmas ativas.
  const opcoesFiltro = useMemo<ChipOption<string>[]>(
    () => [
      { value: TODOS, label: 'Todos' },
      { value: SEM_TURMA, label: 'Sem turma' },
      ...turmas.filter((t) => t.ativa).map((t) => ({ value: t.id, label: t.nome })),
    ],
    [turmas],
  );
  // Se a turma filtrada for desativada, volta para "Todos".
  const filtroAtual = opcoesFiltro.some((o) => o.value === filtro) ? filtro : TODOS;

  const termo = busca.trim();
  const chaveBusca = `${termo}|${filtroAtual}`;
  useEffect(() => {
    if (!termo) return;
    let ativo = true;
    // Espera a pessoa parar de digitar; refaz a busca quando os alunos mudam (novo, transferido).
    const timer = setTimeout(() => {
      const turmaId = filtroAtual === TODOS ? undefined : filtroAtual === SEM_TURMA ? null : filtroAtual;
      buscarAlunos({ termo, turmaId }).then((ids) => {
        if (ativo) setResultadoBusca({ chave: chaveBusca, ids: ids ? new Set(ids) : null });
      });
    }, 300);
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [termo, filtroAtual, chaveBusca, alunos, buscarAlunos]);

  const lista = useMemo(() => {
    const idsDoServidor = termo && resultadoBusca?.chave === chaveBusca ? resultadoBusca.ids : null;
    // Enquanto o servidor responde (ou se ele falhar), filtra o que já está na tela.
    const local = termo.toLocaleLowerCase('pt-BR');
    return alunos
      .filter((a) =>
        filtroAtual === TODOS ? true : filtroAtual === SEM_TURMA ? a.turmaId === null : a.turmaId === filtroAtual,
      )
      .filter((a) =>
        !termo ? true : idsDoServidor ? idsDoServidor.has(a.id) : a.nome.toLocaleLowerCase('pt-BR').includes(local),
      )
      .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [alunos, termo, chaveBusca, resultadoBusca, filtroAtual]);

  const ativos = alunos.filter((a) => a.ativo).length;

  const detalhes = (aluno: Aluno) => {
    const idade = aluno.idade !== null ? `${aluno.idade} anos` : 'Idade não informada';
    const turma = aluno.turmaId ? turmaPorId.get(aluno.turmaId) : undefined;
    const nomeTurma = turma ? `${turma.nome}${turma.ativa ? '' : ' (inativa)'}` : 'Sem turma';
    return `${idade} · ${nomeTurma}`;
  };

  const alternarAtivo = async (aluno: Aluno) => {
    if (aluno.ativo) {
      setDesativando(aluno);
      return;
    }
    const resultado = await definirAlunoAtivo(aluno.id, true);
    avisar('alunos', resultado.ok ? `"${aluno.nome}" reativado.` : resultado.erro);
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 20) + 20 }]}
        keyboardShouldPersistTaps="handled"
      >
        <ListScreenHeader
          title="Cadastro de alunos"
          summary={carregandoCadastros ? 'Carregando…' : `${plural(alunos.length, 'aluno')} · ${plural(ativos, 'ativo')}`}
          search={busca}
          onSearch={setBusca}
          searchPlaceholder="Pesquisar aluno..."
          onAdd={() => setConfirmarNovo(true)}
          addLabel="Adicionar novo aluno"
        >
          <FilterChips
            options={opcoesFiltro}
            value={filtroAtual}
            onChange={setFiltro}
            // "Todos" e "Sem turma" sempre visíveis; só as turmas rolam.
            fixas={2}
            accessibilityLabel="Filtrar por turma"
          />
        </ListScreenHeader>

        <ListTable
          nameLabel="Nome do aluno"
          emptyText={
            carregandoCadastros
              ? 'Carregando alunos…'
              : termo
                ? `Nenhum aluno encontrado para "${termo}".`
                : 'Nenhum aluno encontrado.'
          }
        >
          {lista.map((aluno, index) => (
            <ListRow
              key={aluno.id}
              leading={<Avatar nome={aluno.nome} size={32} />}
              title={aluno.nome}
              meta={detalhes(aluno)}
              active={aluno.ativo}
              last={index === lista.length - 1}
              label={aluno.nome}
              onEdit={() => router.push(`/alunos/${aluno.id}`)}
              // Vincular só aluno SEM turma; quem já tem turma muda pela transferência.
              linkBlocked={aluno.turmaId !== null}
              onLink={() =>
                aluno.turmaId
                  ? avisar(
                      'alunos',
                      `"${aluno.nome}" já está na ${turmaPorId.get(aluno.turmaId)?.nome ?? 'turma'}. Para mudar de turma, use "Transferir aluno" na edição.`,
                    )
                  : setVinculando(aluno)
              }
              onToggle={() => alternarAtivo(aluno)}
            />
          ))}
        </ListTable>
      </ScrollView>

      <ConfirmDialog
        visible={confirmarNovo}
        title="Deseja criar novo aluno?"
        onDismiss={() => setConfirmarNovo(false)}
        onConfirm={() => {
          setConfirmarNovo(false);
          router.push('/alunos/novo');
        }}
      />

      <ConfirmDialog
        visible={!!desativando}
        title={`Desativar "${desativando?.nome}"?`}
        message="O aluno deixa de aparecer nas turmas e nos relatórios, mas os dados são mantidos. Você pode reativá-lo a qualquer momento."
        confirmLabel="Desativar"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setDesativando(null)}
        onConfirm={async () => {
          const aluno = desativando;
          setDesativando(null);
          if (!aluno) return;
          const resultado = await definirAlunoAtivo(aluno.id, false);
          avisar('alunos', resultado.ok ? `"${aluno.nome}" desativado.` : resultado.erro);
        }}
      />

      {/* Aluno sem turma: o mesmo pop-up, no modo "Vincular a uma turma" (grava ao confirmar). */}
      <TransferirAlunoDialog
        aluno={vinculando}
        onDismiss={() => setVinculando(null)}
        onConcluido={(mensagem) => {
          setVinculando(null);
          avisar('alunos', mensagem);
        }}
      />

      <Snackbar
        key={aviso?.id}
        visible={aviso?.area === 'alunos'}
        onDismiss={limparAviso}
        duration={3000}
        style={styles.snackbar}
      >
        {aviso?.area === 'alunos' ? aviso.mensagem : ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  snackbar: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
});
