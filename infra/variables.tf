variable "project_id" {
  description = "Your own Google Cloud project that hosts your instance."
  type        = string
}

variable "billing_account" {
  description = "Billing account ID linked to the project (gcloud billing accounts list), used for the budget alert."
  type        = string
}

variable "region" {
  description = "Region for Cloud Run, Firestore and Cloud Scheduler. Zurich by default."
  type        = string
  default     = "europe-west6"
}

variable "image" {
  description = "Container image on ghcr.io, pulled through an Artifact Registry remote repository."
  type        = string
  # Every push to main publishes :main; :latest only exists after a v* tag.
  # Switch this to a version tag at the first release.
  default = "patrickemoore/olat-mcp:main"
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
