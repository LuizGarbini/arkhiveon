-- As "Notas do Mestre" viviam dentro de sessions.data, que todo membro da
-- campanha lê e que o Realtime transmite. Elas passam para uma tabela própria,
-- lida só por mestre e co-mestre.
--
-- Ordem de aplicação: 1) publicar o site; 2) aplicar esta migração.
-- O site novo lê as notas dos dois lugares, então nada some no intervalo. O site
-- antigo continua salvando: o gatilho recolhe o texto e nunca apaga uma nota.
-- Pode ser reaplicada.
begin;

lock table public.sessions in share row exclusive mode;

create table if not exists public.session_dm_notes (
    -- Adiada: o gatilho guarda a nota antes de a linha da sessão existir.
    session_id uuid primary key references public.sessions(id)
        on delete cascade deferrable initially deferred,
    notes text not null,
    updated_at timestamptz not null default now()
);
alter table public.session_dm_notes enable row level security;
revoke all on public.session_dm_notes from public, anon, authenticated;
-- Só leitura: a escrita passa pelo gatilho de sessions, na mesma transação.
grant select on public.session_dm_notes to authenticated;

drop policy if exists "Staff read session notes" on public.session_dm_notes;
create policy "Staff read session notes" on public.session_dm_notes
    for select to authenticated using (exists (
        select 1 from public.sessions s
        where s.id = session_dm_notes.session_id
            and public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
    ));

-- A tabela fica fora do Realtime de propósito. A mudança em sessions já avisa.

insert into public.session_dm_notes (session_id, notes, updated_at)
select id, data ->> 'dmNotes', updated_at
from public.sessions
where btrim(coalesce(data ->> 'dmNotes', ''), E' \n\r\t') <> ''
on conflict (session_id) do nothing;

do $$
begin
    if exists (
        select 1 from public.sessions s
        where btrim(coalesce(s.data ->> 'dmNotes', ''), E' \n\r\t') <> ''
            and not exists (
                select 1 from public.session_dm_notes n
                where n.session_id = s.id and strpos(n.notes, s.data ->> 'dmNotes') > 0
            )
    ) then
        raise exception 'Há notas de sessão que não foram copiadas. Nada foi alterado.';
    end if;
end;
$$;

-- Tirar o campo não é uma edição: a data de alteração da sessão fica como está.
alter table public.sessions disable trigger sessions_set_updated_at;
update public.sessions set data = data - 'dmNotes' - 'dmNotesChanged'
where data ?| array['dmNotes', 'dmNotesChanged'];
alter table public.sessions enable trigger sessions_set_updated_at;

-- dmNotesChanged: true grava o texto como veio, inclusive vazio; false não mexe.
-- Sem a marca, quem salvou foi o site antigo, que pode não ter carregado a nota:
-- vazio não apaga, e um texto diferente entra depois do que já existia.
create or replace function public.move_session_dm_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_notes text := coalesce(new.data ->> 'dmNotes', '');
    v_changed text := new.data ->> 'dmNotesChanged';
    v_blank boolean := btrim(v_notes, E' \n\r\t') = '';
    v_campaign uuid;
begin
    if not (new.data ?| array['dmNotes', 'dmNotesChanged']) then
        return new;
    end if;
    new.data := new.data - 'dmNotes' - 'dmNotesChanged';

    -- A RLS confere o papel em new.campaign_id. Um insert com o id de uma sessão
    -- de outra campanha não pode alcançar a nota dela.
    if tg_op = 'INSERT' then
        select s.campaign_id into v_campaign from public.sessions s where s.id = new.id;
        if found and v_campaign is distinct from new.campaign_id then
            return new;
        end if;
    end if;

    if v_blank then
        if v_changed = 'true' then
            delete from public.session_dm_notes where session_id = new.id;
        end if;
        return new;
    end if;

    insert into public.session_dm_notes as kept (session_id, notes)
    values (new.id, v_notes)
    on conflict (session_id) do update
    set notes = case
            when v_changed = 'true' or strpos(excluded.notes, kept.notes) > 0 then excluded.notes
            else kept.notes || E'\n\n' || excluded.notes
        end,
        updated_at = now()
    where v_changed = 'true'
        or (v_changed is null and strpos(kept.notes, excluded.notes) = 0);
    return new;
end;
$$;
revoke all on function public.move_session_dm_notes() from public, anon, authenticated;

drop trigger if exists sessions_move_dm_notes on public.sessions;
create trigger sessions_move_dm_notes
    before insert or update on public.sessions
    for each row execute function public.move_session_dm_notes();

notify pgrst, 'reload schema';
commit;
