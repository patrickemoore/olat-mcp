# Google Cloud has no built-in spending cap, so this builds one: the budget
# publishes its updates to Pub/Sub, Pub/Sub pushes them to the service's /budget
# route, and once spend reaches the budget the service unlinks billing from the
# project, which stops everything in it. Billing data lags by hours, so spend can
# pass the budget by what one instance costs in that time; see docs.
resource "google_billing_budget" "this" {
  billing_account = var.billing_account
  display_name    = "${local.name} monthly"

  budget_filter {
    projects = ["projects/${data.google_project.this.number}"]
  }

  amount {
    specified_amount {
      units = tostring(var.budget_amount)
    }
  }

  all_updates_rule {
    pubsub_topic = google_pubsub_topic.budget.id
  }

  dynamic "threshold_rules" {
    for_each = [0.5, 0.9, 1.0]
    content {
      threshold_percent = threshold_rules.value
    }
  }

  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }

  depends_on = [google_pubsub_topic_iam_member.budget_publisher]
}

resource "google_pubsub_topic" "budget" {
  name = "${local.name}-budget"

  depends_on = [google_project_service.this]
}

# Cloud Billing publishes budget updates as this Google-managed account.
resource "google_pubsub_topic_iam_member" "budget_publisher" {
  topic  = google_pubsub_topic.budget.id
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:billing-budget-alert@system.gserviceaccount.com"
}

resource "google_service_account" "budget" {
  account_id   = "${local.name}-budget"
  display_name = "olat-mcp budget notifier"

  depends_on = [google_project_service.this]
}

resource "google_pubsub_subscription" "budget" {
  name  = "${local.name}-budget"
  topic = google_pubsub_topic.budget.id

  push_config {
    push_endpoint = "${google_cloud_run_v2_service.this.uri}/budget"

    oidc_token {
      service_account_email = google_service_account.budget.email
      audience              = local.base_url
    }
  }

  ack_deadline_seconds       = 60
  message_retention_duration = "86400s"

  expiration_policy {
    ttl = ""
  }

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }
}

# Lets the service unlink billing from its own project, and nothing more.
resource "google_project_iam_member" "runtime_billing" {
  project = var.project_id
  role    = "roles/billing.projectManager"
  member  = google_service_account.runtime.member
}
