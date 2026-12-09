resource "google_service_account" "runtime" {
  account_id   = "${local.name}-run"
  display_name = "olat-mcp Cloud Run service"

  depends_on = [google_project_service.this]
}

resource "google_project_iam_member" "runtime_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = google_service_account.runtime.member
}

resource "google_secret_manager_secret_iam_member" "runtime" {
  for_each = {
    session_key          = google_secret_manager_secret.session_key.id
    github_client_secret = google_secret_manager_secret.github_client_secret.id
  }

  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.runtime.member
}

resource "google_cloud_run_v2_service" "this" {
  name                = local.name
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  # MCP clients cannot send Google IAM tokens. The app authenticates every
  # request itself: GitHub OAuth for /mcp, a Google OIDC token for /keepalive.
  invoker_iam_disabled = true

  template {
    service_account                  = google_service_account.runtime.email
    max_instance_request_concurrency = 20

    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.ghcr.repository_id}/${var.image}"
      args  = ["serve", "--http"]

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        # Request-based billing: CPU is only billed while a request is in flight.
        cpu_idle          = true
        startup_cpu_boost = true
      }

      env {
        name  = "OLAT_MCP_BASE_URL"
        value = local.base_url
      }
      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "OLAT_MCP_ALLOWED_GITHUB_LOGIN"
        value = var.github_login
      }
      env {
        name  = "OLAT_MCP_GITHUB_CLIENT_ID"
        value = var.github_client_id
      }
      env {
        name  = "OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT"
        value = google_service_account.keepalive.email
      }
      env {
        name = "OLAT_MCP_GITHUB_CLIENT_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.github_client_secret.secret_id
            version = google_secret_manager_secret_version.github_client_secret.version
          }
        }
      }
      env {
        name = "OLAT_MCP_SESSION_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.session_key.secret_id
            version = google_secret_manager_secret_version.session_key.version
          }
        }
      }
    }
  }

  depends_on = [
    google_project_iam_member.runtime_firestore,
    google_secret_manager_secret_iam_member.runtime,
  ]
}
