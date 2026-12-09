variable "project_id" {
  description = "Your own Google Cloud project that hosts your instance."
  type        = string
}

variable "billing_account" {
  description = "Billing account ID linked to the project (gcloud billing accounts list), used for the budget alert."
  type        = string
}

variable "github_login" {
  description = "The one GitHub login allowed to use this instance."
  type        = string
}

variable "github_client_id" {
  description = "Client ID of your GitHub OAuth app."
  type        = string
}

variable "github_client_secret" {
  description = "Client secret of your GitHub OAuth app. Ephemeral: written to Secret Manager, never to state."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "github_client_secret_version" {
  description = "Bump this when you rotate github_client_secret, so the new value is written."
  type        = number
  default     = 1
}

variable "region" {
  description = "Region for Cloud Run, Firestore and Cloud Scheduler. Zurich by default."
  type        = string
  default     = "europe-west6"
}

variable "image" {
  description = "Container image on ghcr.io, pulled through an Artifact Registry remote repository. Pin a version tag."
  type        = string
  default     = "patrickemoore/olat-mcp:latest"
}

variable "budget_amount" {
  description = "Monthly budget in your billing account's currency. Alerts at 50, 90 and 100 percent."
  type        = number
  default     = 5
}

variable "keepalive_schedule" {
  description = "Cron schedule for the OLAT session keep-alive."
  type        = string
  default     = "*/15 * * * *"
}
