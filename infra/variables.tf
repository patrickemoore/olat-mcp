variable "project_id" {
  description = "Google Cloud project that hosts your own instance."
  type        = string
}

variable "region" {
  description = "Region for Cloud Run. Zurich by default."
  type        = string
  default     = "europe-west6"
}
