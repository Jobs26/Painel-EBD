import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, HelperText, Snackbar } from 'react-native-paper';

import PeopleGroupIcon from '@assets/icons/people-group-sm.svg';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FilterChips, type ChipOption } from '@/components/FilterChips';
import { ListScreenHeader } from '@/components/ListScreenHeader';
import { ListRow, ListTable } from '@/components/ListTable';
import { VincularAlunosDialog } from '@/components/VincularAlunosDialog';
import { useEscola } from '@/data/EscolaContext';
import type { Turma } from '@/data/turmas';
import { colors } from '@/theme';

const TODAS = 'todas';

const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${n} ${n === 1 ? singular : pluralForm}`;

/** Tela "Cadastro de classes" (Figma: "Tela cadastro de classes"). Dados no Supabase. */
export default function TurmasScreen() {
  const insets = useSafeAreaInsets();
  const {
    turmas,
    alunos,
    faixas,
    carregandoCadastros,
    erroCadastros,
    recarregarCadastros,
    definirTurmaAtiva,
    buscarTurmas,
    aviso,
    avisar,
    limparAviso,
  } = useEscola();

  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<string>(TODAS);
  const [confirmarNova, setConfirmarNova] = useState(false);
  const [desativando, setDesativando] = useState<Turma | null>(null);
  const [vinculando, setVinculando] = useState<Turma | null>(null);
  // Resultado da busca no servidor (GET turmas?nome ilike) para o termo digitado.
  const [resultadoBusca, setResultadoBusca] = useState<{ termo: string; ids: Set<string> | null } | null>(null);

  const termo = busca.trim();
  useEffect(() => {
    if (!termo) return;
    let ativo = true;
    // Espera a pessoa parar de digitar; refaz a busca quando as turmas mudam (nova, renomeada).
    const timer = setTimeout(() => {
      buscarTurmas(termo).then((ids) => {
        if (ativo) setResultadoBusca({ termo, ids: ids ? new Set(ids) : null });
      });
    }, 300);
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [termo, turmas, buscarTurmas]);

  const faixaPorId = useMemo(() => new Map(faixas.map((f) => [f.id, f])), [faixas]);

  // Filtro: todas + as faixas ativas ou que alguma turma ainda usa.
  const opcoesFiltro = useMemo<ChipOption<string>[]>(
    () => [
      { value: TODAS, label: 'Todas' },
      ...faixas
        .filter((f) => f.ativa || turmas.some((t) => t.faixaEtariaId === f.id))
        .map((f) => ({ value: f.id, label: f.nome })),
    ],
    [faixas, turmas],
  );
  const filtroAtual = opcoesFiltro.some((o) => o.value === filtro) ? filtro : TODAS;

  // Só alunos ativos contam para a turma.
  const totalAlunos = useMemo(() => {
    const mapa = new Map<string, number>();
    alunos.forEach((a) => a.ativo && a.turmaId && mapa.set(a.turmaId, (mapa.get(a.turmaId) ?? 0) + 1));
    return mapa;
  }, [alunos]);

  const lista = useMemo(() => {
    const idsDoServidor = termo && resultadoBusca?.termo === termo ? resultadoBusca.ids : null;
    // Enquanto o servidor responde (ou se ele falhar), filtra o que já está na tela.
    const local = termo.toLocaleLowerCase('pt-BR');
    return turmas
      .filter((t) => filtroAtual === TODAS || t.faixaEtariaId === filtroAtual)
      .filter((t) =>
        !termo ? true : idsDoServidor ? idsDoServidor.has(t.id) : t.nome.toLocaleLowerCase('pt-BR').includes(local),
      )
      .sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [turmas, termo, resultadoBusca, filtroAtual]);

  const ativas = turmas.filter((t) => t.ativa).length;

  const alternarAtiva = async (turma: Turma) => {
    if (turma.ativa) {
      setDesativando(turma);
      return;
    }
    const resultado = await definirTurmaAtiva(turma.id, true);
    avisar('turmas', resultado.ok ? `Turma "${turma.nome}" reativada.` : resultado.erro);
  };

  const vazio = carregandoCadastros
    ? 'Carregando turmas…'
    : termo
      ? `Nenhuma turma encontrada para "${termo}".`
      : 'Nenhuma turma cadastrada.';

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 20) + 20 }]}
        keyboardShouldPersistTaps="handled"
      >
        <ListScreenHeader
          title="Cadastro de classes"
          summary={carregandoCadastros ? 'Carregando…' : `${plural(turmas.length, 'turma')} · ${plural(ativas, 'ativa')}`}
          search={busca}
          onSearch={setBusca}
          searchPlaceholder="Pesquisar classe..."
          onAdd={() => setConfirmarNova(true)}
          addLabel="Adicionar nova turma"
        >
          <FilterChips
            options={opcoesFiltro}
            value={filtroAtual}
            onChange={setFiltro}
            // "Todas" sempre visível; só as faixas rolam.
            fixas={1}
            accessibilityLabel="Filtrar por faixa etária"
          />
        </ListScreenHeader>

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

        <ListTable nameLabel="Nome da turma" emptyText={vazio}>
          {lista.map((turma, index) => {
            const faixa = faixaPorId.get(turma.faixaEtariaId);
            return (
              <ListRow
                key={turma.id}
                leading={<PeopleGroupIcon />}
                title={turma.nome}
                meta={`${faixa?.nome ?? 'Sem faixa'} · ${plural(totalAlunos.get(turma.id) ?? 0, 'aluno')}`}
                active={turma.ativa}
                inactiveLabel="Inativa"
                last={index === lista.length - 1}
                label={turma.nome}
                onEdit={() => router.push(`/turmas/${turma.id}`)}
                onLink={() => setVinculando(turma)}
                onToggle={() => alternarAtiva(turma)}
              />
            );
          })}
        </ListTable>
      </ScrollView>

      <ConfirmDialog
        visible={confirmarNova}
        title="Deseja criar uma nova turma?"
        onDismiss={() => setConfirmarNova(false)}
        onConfirm={() => {
          setConfirmarNova(false);
          router.push('/turmas/nova');
        }}
      />

      <ConfirmDialog
        visible={!!desativando}
        title={`Desativar "${desativando?.nome}"?`}
        message="A turma deixa de aparecer na Home, nos relatórios e no cadastro de alunos, mas os dados são mantidos. Você pode reativá-la a qualquer momento."
        confirmLabel="Desativar"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setDesativando(null)}
        onConfirm={async () => {
          const turma = desativando;
          setDesativando(null);
          if (!turma) return;
          const resultado = await definirTurmaAtiva(turma.id, false);
          avisar('turmas', resultado.ok ? `Turma "${turma.nome}" desativada.` : resultado.erro);
        }}
      />

      <VincularAlunosDialog
        turma={vinculando}
        onDismiss={() => setVinculando(null)}
        onSaved={(n) => {
          avisar('turmas', `${vinculando?.nome}: ${plural(n, 'aluno')} vinculado${n === 1 ? '' : 's'}.`);
          setVinculando(null);
        }}
      />

      <Snackbar
        key={aviso?.id}
        visible={aviso?.area === 'turmas'}
        onDismiss={limparAviso}
        duration={3000}
        style={styles.snackbar}
      >
        {aviso?.area === 'turmas' ? aviso.mensagem : ''}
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
  erro: {
    marginTop: 12,
    alignItems: 'center',
  },
  snackbar: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
});
