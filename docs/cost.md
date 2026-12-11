# Cost

The default setup costs **USD 0**: each student's deployment runs on Vercel's Hobby plan
with a free Upstash Redis database, and neither asks for a card. Hobby cannot bill: past a
limit, that feature stops until 30 days have passed; nothing is charged. Figures are Vercel's
published [Hobby plan](https://vercel.com/docs/plans/hobby),
[Schedules limits](https://vercel.com/docs/schedules/limits) and Upstash's
[free plan](https://upstash.com/pricing/redis) as of December 2026; check them before relying
on them.

| Limit (free plans) | Allowance a month | Use for one student |
| --- | --- | --- |
| Function invocations | 1,000,000 | ~2,900 keep-alive runs plus a few hundred questions |
| Active CPU | 4 CPU-hours | A tool call takes 0.05 to 0.7 CPU-seconds; a month of daily use is well under 1 hour |
| Provisioned memory | 360 GB-hours | A few GB-hours |
| Function duration | 300 s per request | Searching a whole course takes up to about 30 s |
| Schedule runs | 5,000 | ~2,900 (every 15 minutes) |
| Redis commands (Upstash) | 500,000 | A few per request: roughly 15,000 |
| Redis storage (Upstash) | 250 MB | A few KB |

I pay nothing either: the setup page is static files on GitHub Pages, and no request of a
student's passes through anything of mine.

## Why not Cloudflare's free plan

The first default was a Cloudflare Worker on the Workers Free plan. It caps CPU at 10 ms per
request and cuts off Workers that keep going over; olat-mcp needs 45 to 800 ms (details in
[design](design.md)). The same Worker runs fine on Workers Paid, at USD 5 a month with a card.

## Advanced: Google Cloud

For one student the Cloud Run setup (`uvx olat-mcp setup`) is also expected to cost nothing,
but Google asks for a card. Each service it uses has a free allowance far above what one
person's OLAT questions need. Figures are Google's published free tier as of December 2026.

| Service | Setting | Free allowance | Use for one student, per month |
| --- | --- | --- | --- |
| [Cloud Run](https://cloud.google.com/run/pricing) | Scale to zero, at most 1 instance, 1 vCPU, 512 MiB, request-based billing | 2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds | ~8,600 keep-alive requests plus your questions; a few thousand vCPU-seconds |
| [Cloud Monitoring](https://cloud.google.com/monitoring/pricing) | 1 uptime check, every 15 minutes from 3 regions | 1 million uptime check runs per billing account | ~8,600 runs |
| [Firestore](https://cloud.google.com/free/docs/free-cloud-features) | `(default)` database, native mode | 1 GiB, 50,000 reads and 20,000 writes a day | One session document and the OAuth client registrations |
| [Secret Manager](https://cloud.google.com/free/docs/free-cloud-features) | 2 secrets, 1 version each | 6 active versions, 10,000 accesses | A few accesses per cold start |
| [Artifact Registry](https://cloud.google.com/free/docs/free-cloud-features) | Remote repository caching the image from ghcr.io, keeps 2 versions | 0.5 GB | ~0.1 GB |
| [Cloud Storage](https://cloud.google.com/storage/pricing#cloud-storage-always-free) | OpenTofu state bucket in us-central1, versioned | 5 GB in US regions | A few KB |
| Cloud Logging | Default retention | 50 GiB | Request logs only |

Expected total: **USD 0**.

### Hard spending limit

Google Cloud has no built-in spending cap, so the deployment builds one (Google's documented
pattern): a budget of 5 in your billing account's currency publishes every update to
Pub/Sub, Pub/Sub pushes it to your service's `/budget` route (signed by a dedicated service
account, checked like the keep-alive), and once the month's cost reaches the budget the
service unlinks billing from its own project. Unlinking stops everything in the project, so
nothing more can be charged. If unlinking fails, the route answers with an error and Pub/Sub
retries the push (every 10 seconds at first, backing off to 10 minutes, for up to a day).
The route is part of the server itself (`ts/src/hosts/google/budget.ts`; releases up to 0.2.0
ran the same logic in Python), so it cannot be switched off separately from the service. You get emails at 50 and 90 percent first, and when a forecast
says the month will pass the budget.

The honest limit of this: Google reports cost with a delay of several hours, sometimes up to
a day, so the cap acts on old numbers. What can be spent in that gap is bounded by the setup
itself: at most one instance with 1 vCPU, billed only while it answers. Kept busy around the
clock, that is about USD 2 a day, and only after the free allowance is used up, which alone
takes about two days of non-stop requests. So a runaway bug or a stranger hammering the URL
(who still can't get past the owner code) overshoots the 5 by a few dollars at most, not by
hundreds.

To use the instance again after the cap fired, re-run the setup: it links billing again. If
billing stays unlinked for a long time Google may delete the project's resources; your OLAT
session and the deployment can always be recreated by re-running the setup and `login`.

Free allowances for Cloud Run and uptime checks are per billing account, so running other
projects on the same account counts against them. If Google Cloud is not an option, the same
container on a small VPS costs about EUR 6 a month.

#### Google Workspace accounts

If your Google account belongs to an organization (a Workspace domain rather than a personal
Gmail account), its "domain restricted sharing" policy may refuse the grant that lets Cloud
Billing publish budget updates (`billing-budget-alert@system.gserviceaccount.com`), and setup
stops with an `iam.allowedPolicyMemberDomains` error. An organization admin can allow it for
this one project and re-run setup:

```sh
printf 'name: projects/PROJECT_ID/policies/iam.allowedPolicyMemberDomains\nspec:\n  rules:\n  - allowAll: true\n' > drs.yaml
gcloud services enable orgpolicy.googleapis.com --project PROJECT_ID
gcloud org-policies set-policy drs.yaml --billing-project PROJECT_ID
```
