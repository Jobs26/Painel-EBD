import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, HelperText, Icon, Text } from 'react-native-paper';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MoneyField } from '@/components/CounterField';
import { FormField } from '@/components/FormField';
import { FormScreen, FormStep, formFieldStyles, sairDoFormulario } from '@/components/FormScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SelectField } from '@/components/SelectField';
import { useEscola } from '@/data/EscolaContext';
import { situacaoDaData, type DadosGasto, type Gasto } from '@/data/gastos';
import { isoDaMascara, mascararIso } from '@/data/relatorio';
import { colors, fonts } from '@/theme';
import { formatBRL } from '@/utils/currency';
import { maskDate } from '@/utils/masks';

type GastoFormProps = {
  /** Gasto a editar. Sem ele, o formulário lança um novo gasto. */
  gasto?: Gasto;
  /** Data sugerida para um gasto novo ("AAAA-MM-DD"). */
  dataSugerida?: string;
};

/**
 * Lançamento/edição de gasto (POST/PUT /expenses), na ordem pedida: 1) nome da despesa, tipo da
 * conta (tipos ATIVOS do Perfil → Tipos de despesa) e a descrição opcional logo abaixo do tipo;
 * 2) valor e data do lançamento — a data define o PERÍODO DE AULAS de onde o valor é abatido
 * (precisa haver um período cadastrado que inclua a data).
 */
export function GastoForm({ gasto, dataSugerida }: GastoFormProps) {
  const { periodos, tiposDespesa, criarGasto, atualizarGasto, excluirGasto, avisar } = useEscola();

  const dataBase = gasto?.data ?? dataSugerida;
  const inicial = {
    nome: gasto?.nome ?? '',
    tipoId: gasto?.tipoId ?? null,
    descricao: gasto?.descricao ?? '',
    valor: gasto ? String(Math.round(gasto.valor * 100)) : '',
    data: dataBase ? mascararIso(dataBase) : '',
  };

  const [nome, setNome] = useState(inicial.nome);
  const [tipoId, setTipoId] = useState<string | null>(inicial.tipoId);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [valor, setValor] = useState(inicial.valor);
  const [data, setData] = useState(inicial.data);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const [confirmarRetroativo, setConfirmarRetroativo] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  // GET /expense-types?is_active=true (+ o tipo atual do gasto, mesmo se foi inativado depois).
  const opcoesTipo = tiposDespesa
    .filter((t) => t.ativo || t.id === gasto?.tipoId)
    .map((t) => ({ value: t.id, label: t.nome, detalhe: t.ativo ? undefined : 'inativo' }));

  const nomeOk = nome.trim().length > 0;
  const tipoOk = !!tipoId && opcoesTipo.some((o) => o.value === tipoId);
  const valorReais = valor === '' ? 0 : Number(valor) / 100;
  const valorOk = valorReais > 0;
  const iso = isoDaMascara(data);
  const situacao = iso ? situacaoDaData(iso, periodos) : null;
  const dataOk = !!situacao && !situacao.erro;
  const periodo = situacao?.periodo ? `período "${situacao.periodo.nome}"` : '';
  const digitosData = data.replace(/\D/g, '').length;

  const alterado =
    nome !== inicial.nome ||
    tipoId !== inicial.tipoId ||
    descricao !== inicial.descricao ||
    valor !== inicial.valor ||
    data !== inicial.data;

  const gravar = async () => {
    if (!iso || !tipoId) return;
    const dados: DadosGasto = { nome: nome.trim(), tipoId, descricao: descricao.trim(), valor: valorReais, data: iso };
    setSalvando(true);
    setErroServidor(null);
    const r = gasto ? await atualizarGasto(gasto.id, dados) : await criarGasto(dados);
    setSalvando(false);
    if (!r.ok) {
      setErroServidor(r.erro);
      return;
    }
    avisar('gastos', `${gasto ? 'Gasto atualizado' : 'Gasto lançado'}: ${formatBRL(valorReais)} abatidos do ${periodo}.`);
    sairDoFormulario('/relatorios/gastos');
  };

  const salvar = () => {
    setTentouSalvar(true);
    if (!nomeOk || !tipoOk || !valorOk || !dataOk) return;
    // Retroativo (período que já terminou): pede confirmação se a data é nova.
    if (situacao?.retroativo && (!gasto || iso !== gasto.data)) setConfirmarRetroativo(true);
    else gravar();
  };

  const excluir = async () => {
    if (!gasto) return;
    setConfirmarExclusao(false);
    setSalvando(true);
    const r = await excluirGasto(gasto.id);
    setSalvando(false);
    if (!r.ok) {
      setErroServidor(r.erro);
      return;
    }
    avisar('gastos', `Gasto "${gasto.nome}" excluído.`);
    sairDoFormulario('/relatorios/gastos');
  };

  const campo = {
    height: 48,
    labelStyle: formFieldStyles.label,
    labelPaddingLeft: 4,
    labelGap: 6,
    inputTextStyle: formFieldStyles.inputText,
  };

  const avisoData = !iso
    ? digitosData === 8 || (tentouSalvar && digitosData > 0)
      ? { erro: true, texto: 'Data inválida.' }
      : tentouSalvar
        ? { erro: true, texto: 'Informe a data do gasto.' }
        : null
    : situacao?.erro === 'futura'
      ? { erro: true, texto: 'A data não pode ser futura.' }
      : situacao?.erro === 'sem_periodo'
        ? {
            erro: true,
            texto: 'Nenhum período de aulas inclui esta data. Cadastre ou ajuste o período na tela de Relatórios.',
          }
        : situacao?.erro === 'fechado'
          ? { erro: true, texto: `O ${periodo} está fechado. Escolha uma data de um período aberto.` }
          : situacao?.retroativo
            ? { erro: false, texto: `Lançamento retroativo: será abatido do ${periodo}.` }
            : { erro: false, texto: `Será abatido do ${periodo} (período atual).` };

  return (
    <FormScreen
      title={gasto ? 'Editar gasto' : 'Novo gasto'}
      subtitle="Despesas da escola"
      fallbackHref="/relatorios/gastos"
      dirty={alterado && !salvando}
      footer={
        <View style={styles.rodape}>
          {erroServidor ? (
            <HelperText type="error" visible style={styles.erroServidor}>
              {erroServidor}
            </HelperText>
          ) : null}
          <PrimaryButton
            title={salvando ? 'Salvando…' : gasto ? 'Salvar alterações' : 'Lançar gasto'}
            width={240}
            height={48}
            onPress={salvar}
            disabled={salvando || (!!gasto && !alterado)}
            labelStyle={formFieldStyles.saveLabel}
          />
        </View>
      }
    >
      <FormStep
        numero={1}
        titulo="Despesa"
        subtitulo="Nome, Categoria e descrição."
        concluida={nomeOk && tipoOk}
      >
        <FormField
          {...campo}
          label="Nome da despesa"
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Revistas do 1º semestre"
          autoCapitalize="sentences"
          maxLength={60}
          error={tentouSalvar && !nomeOk}
        />
        {tentouSalvar && !nomeOk ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Informe o nome da despesa.
          </HelperText>
        ) : null}

        <SelectField
          label="Categoria"
          opcoes={opcoesTipo}
          value={tipoId}
          onChange={setTipoId}
          placeholder="Escolha a categoria"
          vazio="Nenhuma categoria ativa"
          error={tentouSalvar && !tipoOk}
        />
        {tentouSalvar && !tipoOk ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            {opcoesTipo.length === 0 ? 'Cadastre um tipo de despesa (categoria) no Perfil.' : 'Escolha a categoria.'}
          </HelperText>
        ) : null}
        <Button
          mode="text"
          icon="tag-multiple-outline"
          compact
          onPress={() => router.push('/perfil/tipos-despesa')}
          textColor={colors.primary}
          style={styles.gerenciar}
          labelStyle={styles.gerenciarLabel}
        >
          Gerenciar tipos de despesa
        </Button>

        <FormField
          {...campo}
          label="Descrição (opcional)"
          value={descricao}
          onChangeText={setDescricao}
          placeholder="Ex.: 40 revistas de alunos e 6 de professores"
          autoCapitalize="sentences"
          maxLength={200}
          multiline
          height={72}
        />
      </FormStep>

      <FormStep numero={2} titulo="Valor e período do lançamento" concluida={valorOk && dataOk}>
        <MoneyField label="Valor" contexto="gasto" value={valor} onChange={setValor} error={tentouSalvar && !valorOk} />
        {tentouSalvar && !valorOk ? (
          <HelperText type="error" visible style={formFieldStyles.helper}>
            Informe o valor do gasto (maior que zero).
          </HelperText>
        ) : null}

        <FormField
          {...campo}
          label="Data do lançamento"
          value={data}
          onChangeText={(v) => setData(maskDate(v))}
          placeholder="DD / MM / AAAA"
          keyboardType="number-pad"
          error={!!avisoData?.erro}
        />
        {avisoData ? (
          avisoData.erro ? (
            <HelperText type="error" visible style={formFieldStyles.helper}>
              {avisoData.texto}
            </HelperText>
          ) : (
            <View style={styles.info}>
              <Icon source={situacao?.retroativo ? 'history' : 'calendar-check'} size={16} color={colors.primary} />
              <Text style={styles.infoTexto}>{avisoData.texto}</Text>
            </View>
          )
        ) : null}
      </FormStep>

      {gasto ? (
        <Button
          mode="text"
          icon="trash-can-outline"
          onPress={() => setConfirmarExclusao(true)}
          disabled={salvando}
          textColor={colors.expense}
          style={styles.excluir}
          labelStyle={styles.excluirLabel}
        >
          Excluir gasto
        </Button>
      ) : null}

      <ConfirmDialog
        visible={confirmarRetroativo}
        title="Deseja realizar lançamentos retroativos?"
        message={`Este gasto será abatido da arrecadação do ${periodo}.`}
        onDismiss={() => setConfirmarRetroativo(false)}
        onConfirm={() => {
          setConfirmarRetroativo(false);
          gravar();
        }}
      />
      <ConfirmDialog
        visible={confirmarExclusao}
        title="Excluir este gasto?"
        message={gasto ? `"${gasto.nome}" (${formatBRL(gasto.valor)}) deixará de ser abatido do período de aulas.` : ''}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        destructive
        onDismiss={() => setConfirmarExclusao(false)}
        onConfirm={excluir}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  rodape: {
    alignItems: 'center',
    gap: 4,
  },
  erroServidor: {
    textAlign: 'center',
  },
  gerenciar: {
    alignSelf: 'flex-start',
    marginTop: -8,
  },
  gerenciarLabel: {
    fontFamily: fonts.interMedium,
    fontSize: 13,
    letterSpacing: 0,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
    paddingLeft: 4,
  },
  infoTexto: {
    flex: 1,
    fontFamily: fonts.interRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.primary,
  },
  excluir: {
    alignSelf: 'center',
  },
  excluirLabel: {
    fontFamily: fonts.nunitoBold,
    fontSize: 15,
    letterSpacing: 0,
  },
});
