# Reading the project needs the Cloud Resource Manager API, and enabling the
# services below needs Service Usage, before this config can manage either. The
# setup wizard turns on cloudresourcemanager, serviceusage and storage (for the
# state bucket) with gcloud before the first apply.
data "google_project" "this" {}

locals {
  name = "olat-mcp"

  # Cloud Run URLs are deterministic, so the service can know its own URL
  # before it exists.
  base_url = "https://${local.name}-${data.google_project.this.number}.${var.region}.run.app"

  services = [
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudbilling.googleapis.com",
    "cloudscheduler.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "pubsub.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
  ]
}

resource "google_project_service" "this" {
  for_each = toset(local.services)

  service            = each.value
  disable_on_destroy = false
}
