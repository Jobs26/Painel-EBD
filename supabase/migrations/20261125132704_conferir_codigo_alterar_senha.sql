-- Migration aplicada no projeto Supabase (versão 20261125132704, nome conferir_codigo_alterar_senha).
-- Cópia versionada para documentação/reprodução. Não edite: crie uma migration nova.
--
-- Perfil → Alterar senha: confere o código que o Supabase Auth enviou por e-mail
-- (supabase.auth.reauthenticate()) antes de liberar a troca, com limite de tentativas.
-- O Auth guarda o código como sha224(email || código) em hex (auth.users.reauthentication_token).

create table public.tentativas_codigo_senha (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  codigo_enviado_em timestamptz not null,
  tentativas smallint not null default 0 check (tentativas >= 0)
);
comment on table public.tentativas_codigo_senha is
  'Tentativas de digitar o código de alteração de senha (por código enviado). Só a função conferir_codigo_senha usa.';

-- RLS ligada e sem políticas: o app não lê nem grava direto, só pela função.
alter table public.tentativas_codigo_senha enable row level security;
revoke all on public.tentativas_codigo_senha from anon, authenticated;

create function public.conferir_codigo_senha(p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_tentativas constant smallint := 5;
  -- Igual ao "Email OTP Expiration" do painel (Authentication → Providers → Email).
  c_validade constant interval := interval '300 seconds';
  v_usuario uuid := auth.uid();
  v_email text;
  v_token text;
  v_enviado timestamptz;
  v_tentativas smallint;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '42501';
  end if;

  select u.email, u.reauthentication_token, u.reauthentication_sent_at
    into v_email, v_token, v_enviado
  from auth.users u
  where u.id = v_usuario;

  if coalesce(v_token, '') = '' or v_enviado is null then
    return jsonb_build_object('status', 'sem_codigo');
  end if;
  if now() > v_enviado + c_validade then
    return jsonb_build_object('status', 'vencido');
  end if;

  -- Código novo (outro envio) zera a contagem.
  insert into public.tentativas_codigo_senha as t (usuario_id, codigo_enviado_em, tentativas)
  values (v_usuario, v_enviado, 0)
  on conflict (usuario_id) do update
    set codigo_enviado_em = excluded.codigo_enviado_em, tentativas = 0
    where t.codigo_enviado_em is distinct from excluded.codigo_enviado_em;

  select t.tentativas into v_tentativas
  from public.tentativas_codigo_senha t
  where t.usuario_id = v_usuario
  for update;

  if v_tentativas >= c_max_tentativas then
    return jsonb_build_object('status', 'bloqueado');
  end if;

  if p_codigo ~ '^[0-9]{6}$'
     and encode(sha224(convert_to(v_email || p_codigo, 'UTF8')), 'hex') = v_token then
    return jsonb_build_object('status', 'ok');
  end if;

  update public.tentativas_codigo_senha t
  set tentativas = t.tentativas + 1
  where t.usuario_id = v_usuario
  returning t.tentativas into v_tentativas;

  if v_tentativas >= c_max_tentativas then
    return jsonb_build_object('status', 'bloqueado');
  end if;
  return jsonb_build_object('status', 'incorreto', 'restantes', c_max_tentativas - v_tentativas);
end;
$$;

revoke execute on function public.conferir_codigo_senha(text) from public, anon;
grant execute on function public.conferir_codigo_senha(text) to authenticated;
