resource "aws_bedrockagent_flow" "user_request_orchestration" {
  name                        = "${local.name_prefix}-UserRequestOrchestrationFlow"
  description                 = "Routes user requests through supervisor agent collaborators, analytics, and report delivery."
  execution_role_arn          = aws_iam_role.bedrock_flow.arn
  customer_encryption_key_arn = var.kms_key_arn

  definition {
    node {
      name = "FlowInputNode"
      type = "Input"

      configuration {
        input {}
      }

      output {
        name = "document"
        type = "Object"
      }
    }

    node {
      name = "NormalizeAndRoute"
      type = "LambdaFunction"

      configuration {
        lambda_function {
          lambda_arn = aws_lambda_function.runtime["router"].arn
        }
      }

      input {
        name       = "codeHookInput"
        type       = "Object"
        expression = "$"
      }

      output {
        name = "functionResponse"
        type = "Object"
      }
    }

    node {
      name = "RequestSupervisorAgent"
      type = "Agent"

      configuration {
        agent {
          agent_alias_arn = aws_bedrockagent_agent_alias.supervisor.agent_alias_arn
        }
      }

      input {
        name       = "agentInputText"
        type       = "String"
        expression = "$.agentPrompt"
      }

      input {
        name       = "sessionAttributes"
        type       = "Object"
        expression = "$.sessionAttributes"
      }

      output {
        name = "agentResponse"
        type = "String"
      }
    }

    node {
      name = "AnalyticsProcessor"
      type = "LambdaFunction"

      configuration {
        lambda_function {
          lambda_arn = aws_lambda_function.runtime["analytics_processor"].arn
        }
      }

      input {
        name       = "codeHookInput"
        type       = "String"
        expression = "$"
      }

      output {
        name = "functionResponse"
        type = "Object"
      }
    }

    node {
      name = "ReportPublisher"
      type = "LambdaFunction"

      configuration {
        lambda_function {
          lambda_arn = aws_lambda_function.runtime["report_publisher"].arn
        }
      }

      input {
        name       = "codeHookInput"
        type       = "Object"
        expression = "$"
      }

      output {
        name = "functionResponse"
        type = "Object"
      }
    }

    node {
      name = "FlowOutputNode"
      type = "Output"

      configuration {
        output {}
      }

      input {
        name       = "document"
        type       = "Object"
        expression = "$"
      }
    }

    connection {
      name   = "input_to_router"
      source = "FlowInputNode"
      target = "NormalizeAndRoute"
      type   = "Data"

      configuration {
        data {
          source_output = "document"
          target_input  = "codeHookInput"
        }
      }
    }

    connection {
      name   = "router_to_supervisor_prompt"
      source = "NormalizeAndRoute"
      target = "RequestSupervisorAgent"
      type   = "Data"

      configuration {
        data {
          source_output = "functionResponse"
          target_input  = "agentInputText"
        }
      }
    }

    connection {
      name   = "router_to_supervisor_session"
      source = "NormalizeAndRoute"
      target = "RequestSupervisorAgent"
      type   = "Data"

      configuration {
        data {
          source_output = "functionResponse"
          target_input  = "sessionAttributes"
        }
      }
    }

    connection {
      name   = "supervisor_to_analytics"
      source = "RequestSupervisorAgent"
      target = "AnalyticsProcessor"
      type   = "Data"

      configuration {
        data {
          source_output = "agentResponse"
          target_input  = "codeHookInput"
        }
      }
    }

    connection {
      name   = "analytics_to_report"
      source = "AnalyticsProcessor"
      target = "ReportPublisher"
      type   = "Data"

      configuration {
        data {
          source_output = "functionResponse"
          target_input  = "codeHookInput"
        }
      }
    }

    connection {
      name   = "report_to_output"
      source = "ReportPublisher"
      target = "FlowOutputNode"
      type   = "Data"

      configuration {
        data {
          source_output = "functionResponse"
          target_input  = "document"
        }
      }
    }
  }
}
