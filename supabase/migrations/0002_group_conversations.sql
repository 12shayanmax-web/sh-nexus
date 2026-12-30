-- NEXUS v1.1: group conversation creation
create or replace function public.create_group_conversation(
  p_creator_id uuid,
  p_member_ids uuid[],
  p_title text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conversation_id uuid;
  v_member_id uuid;
  v_unique_count integer;
begin
  if p_title is null or char_length(trim(p_title)) not between 2 and 60 then
    raise exception 'invalid group title';
  end if;
  if p_member_ids is null or cardinality(p_member_ids) < 2 or cardinality(p_member_ids) > 14 then
    raise exception 'group requires 2 to 14 other members';
  end if;
  select count(distinct member_id) into v_unique_count from unnest(p_member_ids) as ids(member_id);
  if v_unique_count <> cardinality(p_member_ids) then
    raise exception 'duplicate group member';
  end if;

  foreach v_member_id in array p_member_ids loop
    if v_member_id = p_creator_id then raise exception 'creator must not be repeated'; end if;
    if not exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = p_creator_id and f.addressee_id = v_member_id)
          or (f.requester_id = v_member_id and f.addressee_id = p_creator_id))
    ) then
      raise exception 'all group members must be accepted friends';
    end if;
  end loop;

  insert into public.conversations(title, kind, created_by)
  values (trim(p_title), 'group', p_creator_id)
  returning id into v_conversation_id;

  insert into public.conversation_members(conversation_id, user_id, role)
  values (v_conversation_id, p_creator_id, 'owner');

  insert into public.conversation_members(conversation_id, user_id, role)
  select v_conversation_id, unnest(p_member_ids), 'member';

  return v_conversation_id;
end;
$$;

revoke execute on function public.create_group_conversation(uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.create_group_conversation(uuid, uuid[], text) to service_role;
