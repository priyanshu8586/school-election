-- 0005_seed_sample.sql
-- SAMPLE DATA FOR DEVELOPMENT ONLY. Do not run in production.
-- Creates one school, classes, sections, houses and a position library.
-- Contains no students, no admins, no ballots and no votes.
-- All names below are placeholders the administrator can edit or delete.
-- NOT YET EXECUTED against a database.

begin;

insert into schools (slug, name) values ('my-school', 'Sample School (edit me)');

insert into classes (school_id, name, sort_order)
select s.id, c.name, c.ord
from schools s,
     (values ('Class 8', 8), ('Class 9', 9), ('Class 10', 10), ('Class 11', 11), ('Class 12', 12)) as c(name, ord)
where s.slug = 'my-school';

insert into sections (school_id, class_id, name)
select cl.school_id, cl.id, sec.name
from classes cl, (values ('A'), ('B')) as sec(name)
where cl.school_id = (select id from schools where slug = 'my-school');

insert into houses (school_id, name, color_hex)
select s.id, h.name, h.color
from schools s,
     (values ('Red House', '#D64545'), ('Blue House', '#2F6FDE'),
             ('Green House', '#2E9D5B'), ('Yellow House', '#E0A800')) as h(name, color)
where s.slug = 'my-school';

-- Position library. requires_house drives the "House Name" dropdown in the candidate form.
insert into election_positions (school_id, name, description, winner_count, max_votes_per_voter, requires_house)
select s.id, p.name, p.descr, 1, 1, p.req_house
from schools s,
     (values
       ('Head Boy',            'Leads the student body.',                    false),
       ('Head Girl',           'Leads the student body.',                    false),
       ('Sports Captain',     'Leads school sports activities.',            false),
       ('Cultural Captain',   'Leads cultural events.',                     false),
       ('House Captain',      'Leads one house. Candidate needs a house.',  true),
       ('Vice House Captain', 'Supports the house captain.',                true),
       ('Class Representative','Represents one class.',                     false)
     ) as p(name, descr, req_house)
where s.slug = 'my-school';

commit;
