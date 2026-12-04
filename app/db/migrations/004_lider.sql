-- Instituto SOW · Etapa 1 · cadastro pela líder

-- A líder pode desmarcar uma autorização ainda não conferida, enquanto a célula estiver aberta.
create policy lider_apagar on autorizacao for delete to sow_app
  using (conferida_em is null and exists
    (select 1 from inscricao i where i.id = inscricao_id and ctx_grupo_editavel(i.grupo_edicao_id) and i.status = 'rascunho'));

-- Reaproveitar uma criança de edição anterior (mesma célula ou célula de origem).
-- A líder não enxerga o cadastro antigo; aqui ela só completa nascimento e sexo que faltarem
-- e cria a inscrição em rascunho na própria célula.
create function lider_reaproveitar(p_crianca bigint, p_nascimento date, p_sexo text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_ge bigint := ctx_grupo_edicao_id();
  v_edicao bigint;
  v_id bigint;
begin
  if v_ge is null or not ctx_grupo_editavel(v_ge) then
    raise exception 'A célula não está aberta para cadastro.' using errcode = '42501';
  end if;
  if not ctx_crianca_sugerida(p_crianca) then
    raise exception 'Esta criança não está na lista de sugestões da célula.' using errcode = '42501';
  end if;
  update pessoa set data_nascimento = coalesce(data_nascimento, p_nascimento),
                    sexo = coalesce(sexo, p_sexo)
   where id = p_crianca;
  select edicao_id into v_edicao from grupo_edicao where id = v_ge;
  insert into inscricao (edicao_id, grupo_edicao_id, crianca_id)
  values (v_edicao, v_ge, p_crianca) returning id into v_id;
  return v_id;
end $$;
