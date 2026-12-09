#!/usr/bin/env bash
# Lets the repository's "Ops" workflow (.github/workflows/ops.yml) run gcloud
# and tofu against one olat-mcp project, so deploys and checks can run from
# GitHub Actions instead of a laptop. Run it once in Cloud Shell:
#   bash ops-access.sh PROJECT_ID [OWNER/REPO]
# Only a manual run of ops.yml in that repository can use the access.
# Undo: bash ops-access.sh PROJECT_ID [OWNER/REPO] --revoke
set -euo pipefail
P=$1
REPO=${2:-patrickemoore/olat-mcp}
SA="olat-mcp-ops@$P.iam.gserviceaccount.com"
N=$(gcloud projects describe "$P" --format='value(projectNumber)')
BA=$(gcloud billing projects describe "$P" --format='value(billingAccountName)')
BA=${BA#billingAccounts/}
MEMBER="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/olat-mcp-ops/attribute.repository/$REPO"

if [[ ${3:-} == --revoke ]]; then
  gcloud iam workload-identity-pools delete olat-mcp-ops --location=global --project="$P" -q
  for r in billing.user billing.costsManager; do
    gcloud billing accounts remove-iam-policy-binding "$BA" --member="serviceAccount:$SA" --role="roles/$r" >/dev/null
  done
  gcloud iam service-accounts delete "$SA" --project="$P" -q
  exit
fi

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project="$P"
gcloud iam workload-identity-pools create olat-mcp-ops --location=global --project="$P"
gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=olat-mcp-ops --project="$P" \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition="assertion.repository=='$REPO' && assertion.event_name=='workflow_dispatch' && assertion.job_workflow_ref.startsWith('$REPO/.github/workflows/ops.yml@')"
gcloud iam service-accounts create olat-mcp-ops --project="$P" --display-name="olat-mcp ops workflow"
gcloud iam service-accounts add-iam-policy-binding "$SA" --project="$P" \
  --role=roles/iam.workloadIdentityUser --member="$MEMBER" >/dev/null
gcloud projects add-iam-policy-binding "$P" --member="serviceAccount:$SA" \
  --role=roles/owner --condition=None >/dev/null
# Budgets live on the billing account; billing.user lets setup relink billing
# after the USD cap has unlinked it.
for r in billing.user billing.costsManager; do
  gcloud billing accounts add-iam-policy-binding "$BA" --member="serviceAccount:$SA" --role="roles/$r" >/dev/null
done
echo "Done. Project number: $N"
