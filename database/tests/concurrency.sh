#!/usr/bin/env bash
# concurrency.sh — many simultaneous cast_vote() calls from ONE student for ONE position.
# Expected: exactly one succeeds, the rest fail with already_voted, and exactly one ballot exists.
# Usage: PSQL="psql -h /tmp -p 5544 -U postgres" ./concurrency.sh <scratch_db_with_migrations_applied>
set -u
DB="${1:?scratch database name}"; PSQL="${PSQL:-psql}"; N="${N:-20}"
$PSQL -q -d "$DB" <<'SQL'
insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','cc-school','Concurrency School');
insert into classes(id,school_id,name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10');
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000901');
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status) values
 ('00000000-0000-0000-0000-000000000b01','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000901','VOTER','The Voter','00000000-0000-0000-0000-0000000000c1','active'),
 ('00000000-0000-0000-0000-000000000b02','00000000-0000-0000-0000-0000000000a1',null,'CAND1','Cand One','00000000-0000-0000-0000-0000000000c1','active'),
 ('00000000-0000-0000-0000-000000000b03','00000000-0000-0000-0000-0000000000a1',null,'CAND2','Cand Two','00000000-0000-0000-0000-0000000000c1','active');
insert into election_positions(id,school_id,name) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','Head Boy');
insert into elections(id,school_id,name,start_at,end_at) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','CC Election',now()-interval '1 hour',now()+interval '1 hour');
insert into election_position_links(election_id,position_id) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1');
insert into candidates(id,school_id,election_id,position_id,student_id,status) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000b02','approved'),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000b03','approved');
update elections set status='upcoming' where id='00000000-0000-0000-0000-0000000000e1';
update elections set status='voting_open' where id='00000000-0000-0000-0000-0000000000e1';
select issue_voting_authorizations('00000000-0000-0000-0000-0000000000e1');
SQL
OUT=$(mktemp -d)
for i in $(seq 1 "$N"); do
  ( $PSQL -q -t -A -d "$DB" -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000901'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d$(( i % 2 + 1 ))']::uuid[])" >"$OUT/$i.out" 2>"$OUT/$i.err"; echo $? >"$OUT/$i.rc" ) &
done
wait
OK=$(grep -lx 0 "$OUT"/*.rc | wc -l); DUP=$(grep -l "already_voted" "$OUT"/*.err | wc -l)
BALLOTS=$($PSQL -q -t -A -d "$DB" -c "select count(*) from anonymous_ballots")
SELS=$($PSQL -q -t -A -d "$DB" -c "select count(*) from ballot_selections")
echo "attempts=$N succeeded=$OK rejected_as_already_voted=$DUP ballots=$BALLOTS selections=$SELS"
rm -rf "$OUT"
[ "$OK" = 1 ] && [ "$DUP" = $((N-1)) ] && [ "$BALLOTS" = 1 ] && [ "$SELS" = 1 ] && echo "CONCURRENCY: PASS" || { echo "CONCURRENCY: FAIL"; exit 1; }
