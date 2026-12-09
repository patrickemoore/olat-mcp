data "google_project" "this" {}

locals {
  name = "olat-mcp"

  # Cloud Run URLs are deterministic, so the service can know its own URL
  # before it exists, and the OAuth app can be registered before the first apply.
  base_url = "https://${local.name}-${data.google_project.this.number}.${var.region}.run.app"

  services = [
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudscheduler.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
  ]
}

resource "google_project_service" "this" {
  for_each = toset(local.services)

  service            = each.value
  disable_on_destroy = false
}
