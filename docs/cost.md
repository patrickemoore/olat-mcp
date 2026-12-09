# Cost

For one student the cloud setup is expected to cost nothing. Each service it uses has a free
allowance far above what one person's OLAT questions need. Figures are Google's published
free tier as of December 2026; check the linked pages before relying on them.

| Service | Setting | Free allowance | Use for one student, per month |
| --- | --- | --- | --- |
| [Cloud Run](https://cloud.google.com/run/pricing) | Scale to zero, at most 1 instance, 1 vCPU, 512 MiB, request-based billing | 2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds | ~3,000 keep-alive requests plus your questions; a few thousand vCPU-seconds |
| [Cloud Scheduler](https://cloud.google.com/scheduler/pricing) | 1 job, every 15 minutes | 3 jobs per billing account | 1 job |
| [Firestore](https://cloud.google.com/free/docs/free-cloud-features) | `(default)` database, native mode | 1 GiB, 50,000 reads and 20,000 writes a day | One session document and the OAuth client registrations |
| [Secret Manager](https://cloud.google.com/free/docs/free-cloud-features) | 2 secrets, 1 version each | 6 active versions, 10,000 accesses | A few accesses per cold start |
| [Artifact Registry](https://cloud.google.com/free/docs/free-cloud-features) | Remote repository caching the image from ghcr.io, keeps 2 versions | 0.5 GB | ~0.1 GB |
| [Cloud Storage](https://cloud.google.com/storage/pricing#cloud-storage-always-free) | OpenTofu state bucket in us-central1, versioned | 5 GB in US regions | A few KB |
| Cloud Logging | Default retention | 50 GiB | Request logs only |

Expected total: **USD 0**. A budget alert (default 5 in your billing currency) emails you at
50, 90 and 100 percent. Google Cloud has no hard spending cap, so the alert, the one-instance
limit and the owner-code sign-in in front of every OLAT call are what keep a bug or a stranger
from running up a bill.

Free allowances for Cloud Run and Cloud Scheduler are per billing account, so running other
projects on the same account counts against them. If Google Cloud is not an option, the same
container on a small VPS costs about EUR 6 a month.
