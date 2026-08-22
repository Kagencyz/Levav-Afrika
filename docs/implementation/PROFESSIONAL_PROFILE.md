# Professional profile implementation

WP-0103 stores professional profile basics and self-declared section rows in
Postgres. The legacy `talents.category` column is backfilled into
`self_described_title`, mapped to `career_role_id` on exact active taxonomy
matches, and then removed. New profiles write taxonomy fields only.

## Privacy and events

Profiles and every section default to `private`. Public reads apply both the
parent section visibility and the individual row visibility on the server.
Person-owned writes never gain an administrator bypass. Table `DELETE` and
`TRUNCATE` grants are revoked. Migration 0009 also removes every DELETE/ALL
RLS policy; owner-scoped deletion is exposed only through the constrained
`delete_owned_profile_item` function.

PDR-0009 remains binding: Levav does not yet have a durable audit store. Until
that system exists, `profile.section.updated`, `profile.visibility.changed`
and `profile.image.uploaded` are emitted as structured server logs with a
correlation id and no profile values. These events must migrate into the audit
store when SEC-005 is implemented. The application must not describe the logs
as an audit trail before that migration exists.

## Images

The server accepts at most 3 MB of JPEG or PNG source bytes so the base64 JSON
request remains below Vercel's 4.5 MB body limit. It validates magic bytes and
container structure, then Sharp decodes and re-encodes pixels. That decode is
the load-bearing protection against disguised/polyglot files and also strips
EXIF/GPS metadata.

Each upload is namespaced by the already-public profile ID, never by the
private owner user ID. Each upload produces real responsive variants:

- photo: 256, 512 and 768 pixels;
- cover: 640, 1280 and 1600 pixels.

The private Supabase bucket keeps a separate 5 MB JPEG/PNG limit. Public and
owner reads receive short-lived signed URLs; the UI uses `srcset` and remains
usable when images fail or are blocked. The Postgres upload counter limits a
member to 12 uploads per hour across Vercel instances.

Supabase protects its Storage schema from direct SQL deletion. Consequently,
the database rollback removes all WP-0103 tables, types, functions and columns,
but deliberately retains the `profile-images` bucket. After its objects are
removed through the Storage API, an operator may delete that bucket through
the same API. Direct SQL deletion is prohibited because it can orphan provider
objects.

## Staging verification

Migration 0008 forward and rollback were rehearsed on the empty
`levav-talent-staging` project (`ftgbremlxpouwubyrccv`). Policy hardening 0009
and foreign-key indexes 0010 were then applied and queried in the same staging
project. The final state has six profile tables, no legacy category column, a
private 5 MB bucket, RLS with no DELETE/ALL policy, zero `DELETE`/`TRUNCATE`
table grants for `anon`, `authenticated` or `levav_app`, and the delete
function executable only by `levav_app`.

The only Supabase security-advisor result is the pre-existing `pg_trgm`
extension-in-public warning. The profile foreign-key warnings are cleared;
unused-index notices are expected while staging remains empty.

Staging had no legacy talent rows, so the category mapping rate was 0/0 and is
not measurable there. Before production rollout, record the live denominator
and exact-match numerator without changing data:

```sql
select
  count(*) filter (where category is not null) as legacy_categories,
  count(*) filter (
    where category is not null and exists (
      select 1 from career_roles r
      where r.active = true and lower(r.name) = lower(talents.category)
    )
  ) as exact_taxonomy_matches
from talents;
```
