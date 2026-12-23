import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

export const [kabir, mira, stranger] = [1, 2, 3].map(
  (n) => '00000000-0000-4000-8000-00000000000' + n,
)

/* Only the parts of Supabase and Tandem that Lantern leans on. */
export async function household() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create schema tandem;
    create table tandem.members(id uuid primary key, name text not null);
    create table tandem.entries(merchant text not null, kind text not null, paid_at timestamp(0) not null);
    create function tandem.member() returns uuid language plpgsql stable set search_path='' as $$
    begin
      if not exists(select 1 from tandem.members where id=auth.uid()) then
        raise exception 'Household membership required' using errcode='42501';
      end if;
      return auth.uid();
    end $$;
    insert into tandem.members values ('${kabir}','Kabir'),('${mira}','Mira');`)
  for (const file of (await readdir('supabase/migrations')).sort())
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'))
  const as = (user, sql, values = [], role = 'authenticated') =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user])
      await tx.exec('set local role ' + role)
      return (await tx.query(`select ${sql} as result`, values)).rows[0].result
    })
  return {
    db,
    as,
    list: async (user = kabir) => (await as(user, 'public.lantern()')).wishes,
    add: (user, name, kind = 'Eat') => as(user, 'public.lantern_add($1,$2,$3)', [name, kind, '']),
    act: (user, id, action, day = null, words = null) =>
      as(user, 'public.lantern_act($1,$2,$3,$4)', [id, action, day, words]),
    edit: (user, id, name, kind = 'Eat', day = null, words = null) =>
      as(user, 'public.lantern_edit($1,$2,$3,$4,$5,$6)', [id, name, kind, '', day, words]),
    pay: (merchant, when = 'now()', kind = 'Expense') =>
      db.query(
        `insert into tandem.entries values($1,$2,(${when}) at time zone 'Asia/Kolkata' + interval '1 second')`,
        [merchant, kind],
      ),
    day: async (offset) =>
      (await db.query('select (lantern.today()+$1::int)::text as d', [offset])).rows[0].d,
    today: async () => (await db.query('select lantern.today()::text as d')).rows[0].d,
  }
}
