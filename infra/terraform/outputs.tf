output "lambda_function_arns" {
  description = "Lambda function ARNs."
  value       = { for key, function in aws_lambda_function.runtime : key => function.arn }
}

output "domain_agent_alias_arns" {
  description = "Domain Bedrock agent alias ARNs."
  value       = { for key, alias in aws_bedrockagent_agent_alias.domain : key => alias.agent_alias_arn }
}

output "supervisor_agent_alias_arn" {
  description = "Supervisor Bedrock agent alias ARN."
  value       = aws_bedrockagent_agent_alias.supervisor.agent_alias_arn
}

output "flow_arn" {
  description = "Bedrock flow ARN."
  value       = aws_bedrockagent_flow.user_request_orchestration.arn
}
