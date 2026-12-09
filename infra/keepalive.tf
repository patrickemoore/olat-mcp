# Keeps the OLAT session from idling out. A Cloud Monitoring uptime check calls
# /keepalive every 15 minutes from three regions with an OIDC token of the
# project's Monitoring service agent; uptime checks are free at this volume.
# (Cloud Scheduler was the first choice, but its API refused every call in a
# Google Workspace organization even with Owner rights.)
locals {
  keepalive_caller = "service-${data.google_project.this.number}@gcp-sa-monitoring-notification.iam.gserviceaccount.com"
}

resource "google_monitoring_uptime_check_config" "keepalive" {
  display_name     = "${local.name} keep-alive"
  period           = "900s"
  timeout          = "30s"
  selected_regions = ["EUROPE", "USA_OREGON", "USA_VIRGINIA"]

  monitored_resource {
    type = "cloud_run_revision"
    labels = {
      project_id   = var.project_id
      service_name = google_cloud_run_v2_service.this.name
      location     = var.region
    }
  }

  http_check {
    path           = "/keepalive"
    request_method = "POST"
    content_type   = "URL_ENCODED" # required for POST; the body stays empty
    use_ssl        = true

    service_agent_authentication {
      type = "OIDC_TOKEN"
    }
  }

  depends_on = [google_project_service.this]
}
