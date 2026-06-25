variable "aws_region" {
  description = "AWS region for Bedrock, Lambda, IAM, and supporting resources."
  type        = string
  default     = "us-gov-west-1"
}

variable "project_name" {
  description = "Name prefix for deployed resources."
  type        = string
  default     = "bedrock-agentic-reporting"
}

variable "environment" {
  description = "Deployment environment name."
  type        = string
  default     = "dev"
}

variable "bedrock_agent_foundation_model" {
  description = "Foundation model ID used by Bedrock agents."
  type        = string
  default     = "openai.gpt-oss-120b-1:0"
}

variable "lambda_build_dir" {
  description = "Compiled TypeScript build directory to package for Lambda. Run npm run build before terraform apply."
  type        = string
  default     = "../../dist"
}

variable "allow_simulated_api" {
  description = "Allow Lambda dispatcher to return simulated results when domain API endpoints are not configured."
  type        = bool
  default     = false
}

variable "domain_api_base_urls" {
  description = "Base URLs for production domain APIs."
  type = object({
    edd            = string
    xship_report   = string
    xship_download = string
    relationship   = string
  })
  default = {
    edd            = ""
    xship_report   = ""
    xship_download = ""
    relationship   = ""
  }
}

variable "report_callback_url" {
  description = "Optional report delivery callback URL. Leave empty to return reports inline."
  type        = string
  default     = ""
}

variable "kms_key_arn" {
  description = "Optional KMS key ARN for Bedrock agent and flow encryption."
  type        = string
  default     = null
}

variable "tags" {
  description = "Additional tags applied to resources."
  type        = map(string)
  default     = {}
}
