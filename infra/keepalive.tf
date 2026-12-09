# Keeps the OLAT session from idling out. Cloud Scheduler gives three jobs per
# billing account for free; each run wakes the service for about a second.
resource "google_service_account" "keepalive" {
  account_id   = "${local.name}-keepalive"
  display_name = "olat-mcp keep-alive caller"

  depends_on = [google_project_service.this]
}

resource "google_cloud_scheduler_job" "keepalive" {
  name             = "${local.name}-keepalive"
  region           = var.region
  schedule         = var.keepalive_schedule
  time_zone        = "Europe/Zurich"
  attempt_deadline = "60s"

  retry_config {
    retry_count = 0
  }

  http_target {
    uri         = "${google_cloud_run_v2_service.this.uri}/keepalive"
    http_method = "POST"

    oidc_token {
      service_account_email = google_service_account.keepalive.email
      audience              = local.base_url
    }
  }

  depends_on = [google_project_service.this]
}
