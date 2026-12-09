output "project_id" {
  description = "Project to pass to olat-mcp login --project."
  value       = var.project_id
}

output "service_url" {
  description = "Public URL of your instance."
  value       = local.base_url
}

output "mcp_url" {
  description = "MCP endpoint to add as a custom connector."
  value       = "${local.base_url}/mcp"
}

output "claude_connector_link" {
  description = "Opens Claude's Add custom connector dialog pre-filled with your instance."
  value       = "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=OLAT&connectorUrl=${urlencode("${local.base_url}/mcp")}"
}

output "owner_code" {
  description = "Code the connector's sign-in page asks for. Re-run setup or `tofu output -raw owner_code` to see it."
  value       = random_password.owner_code.result
  sensitive   = true
}
