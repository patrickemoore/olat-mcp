# Free tier covers one Firestore database per project.
resource "google_firestore_database" "default" {
  name                    = "(default)"
  location_id             = var.region
  type                    = "FIRESTORE_NATIVE"
  delete_protection_state = "DELETE_PROTECTION_DISABLED"
  deletion_policy         = "DELETE"

  depends_on = [google_project_service.this]
}

# Fernet key for the OLAT session and the OAuth client store in Firestore.
# olat-mcp login reads it with your own credentials to encrypt the session.
resource "random_bytes" "session_key" {
  length = 32
}

resource "google_secret_manager_secret" "session_key" {
  secret_id = "${local.name}-session-key"

  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }

  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_version" "session_key" {
  secret      = google_secret_manager_secret.session_key.id
  secret_data = replace(replace(random_bytes.session_key.base64, "+", "-"), "/", "_")
}

resource "google_secret_manager_secret" "github_client_secret" {
  secret_id = "${local.name}-github-client-secret"

  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }

  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_version" "github_client_secret" {
  secret                 = google_secret_manager_secret.github_client_secret.id
  secret_data_wo         = var.github_client_secret
  secret_data_wo_version = var.github_client_secret_version
}
