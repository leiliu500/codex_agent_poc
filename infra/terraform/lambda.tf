data "archive_file" "lambda_bundle" {
  type        = "zip"
  source_dir  = abspath("${path.module}/${var.lambda_build_dir}")
  output_path = "${path.module}/lambda-runtime.zip"
}

resource "aws_lambda_function" "runtime" {
  for_each = local.lambda_functions

  function_name    = "${local.name_prefix}-${each.value.name}"
  description      = each.value.description
  role             = aws_iam_role.lambda.arn
  runtime          = "nodejs20.x"
  handler          = each.value.handler
  filename         = data.archive_file.lambda_bundle.output_path
  source_code_hash = data.archive_file.lambda_bundle.output_base64sha256
  timeout          = each.value.timeout
  memory_size      = 512

  environment {
    variables = local.lambda_environment
  }
}

resource "aws_lambda_permission" "allow_bedrock_action_dispatcher" {
  for_each = aws_bedrockagent_agent.domain

  statement_id  = "AllowBedrockActionDispatcher${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.runtime["action_dispatcher"].function_name
  principal     = "bedrock.amazonaws.com"
  source_arn    = each.value.agent_arn
}

resource "aws_lambda_permission" "allow_bedrock_flow_lambdas" {
  for_each = {
    router              = aws_lambda_function.runtime["router"]
    analytics_processor = aws_lambda_function.runtime["analytics_processor"]
    report_publisher    = aws_lambda_function.runtime["report_publisher"]
  }

  statement_id   = "AllowBedrockFlow${each.key}"
  action         = "lambda:InvokeFunction"
  function_name  = each.value.function_name
  principal      = "bedrock.amazonaws.com"
  source_account = data.aws_caller_identity.current.account_id
}
