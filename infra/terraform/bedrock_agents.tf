resource "aws_bedrockagent_agent" "domain" {
  for_each = local.domain_agents

  agent_name                  = "${local.name_prefix}-${each.value.name}"
  agent_resource_role_arn     = aws_iam_role.bedrock_agent.arn
  customer_encryption_key_arn = var.kms_key_arn
  foundation_model            = var.bedrock_agent_foundation_model
  idle_session_ttl_in_seconds = 900
  instruction                 = each.value.instruction
  prepare_agent               = false
}

resource "aws_bedrockagent_agent_action_group" "domain" {
  for_each = local.domain_agents

  action_group_name          = each.value.action_group_name
  action_group_state         = "ENABLED"
  agent_id                   = aws_bedrockagent_agent.domain[each.key].agent_id
  agent_version              = "DRAFT"
  description                = "Action group for ${each.value.name}."
  prepare_agent              = true
  skip_resource_in_use_check = true

  action_group_executor {
    lambda = aws_lambda_function.runtime["action_dispatcher"].arn
  }

  api_schema {
    payload = file(each.value.schema_path)
  }

  depends_on = [aws_lambda_permission.allow_bedrock_action_dispatcher]
}

resource "aws_bedrockagent_agent_alias" "domain" {
  for_each = local.domain_agents

  agent_alias_name = each.value.alias_name
  agent_id         = aws_bedrockagent_agent.domain[each.key].agent_id
  description      = "Production alias for ${each.value.name}."

  depends_on = [aws_bedrockagent_agent_action_group.domain]
}

resource "aws_bedrockagent_agent" "supervisor" {
  agent_name                  = "${local.name_prefix}-RequestSupervisorAgent"
  agent_resource_role_arn     = aws_iam_role.bedrock_agent.arn
  agent_collaboration         = "SUPERVISOR_ROUTER"
  customer_encryption_key_arn = var.kms_key_arn
  foundation_model            = var.bedrock_agent_foundation_model
  idle_session_ttl_in_seconds = 900
  prepare_agent               = false
  instruction                 = <<-EOT
    You are the supervisor for a production reporting assistant. Classify each user
    request into exactly one domain: EDD, XShipReport, XShipDownload, or Relationship.
    Then select the exact use case name from the provided catalog context. If required
    parameters are missing, ask concise follow-up questions before dispatch. Delegate
    execution to the matching collaborator. Do not invent report data. Return structured
    task results suitable for analytics and report delivery.
  EOT
}

resource "aws_bedrockagent_agent_collaborator" "domain" {
  for_each = local.domain_agents

  agent_id                   = aws_bedrockagent_agent.supervisor.agent_id
  collaborator_name          = each.value.name
  collaboration_instruction  = each.value.collaborator_instruction
  relay_conversation_history = "TO_COLLABORATOR"
  prepare_agent              = true

  agent_descriptor {
    alias_arn = aws_bedrockagent_agent_alias.domain[each.key].agent_alias_arn
  }
}

resource "aws_bedrockagent_agent_alias" "supervisor" {
  agent_alias_name = "supervisor-prod"
  agent_id         = aws_bedrockagent_agent.supervisor.agent_id
  description      = "Production alias for RequestSupervisorAgent."

  depends_on = [aws_bedrockagent_agent_collaborator.domain]
}
