data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda" {
  name               = "${local.name_prefix}-lambda-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
}

data "aws_iam_policy_document" "lambda_runtime" {
  statement {
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:PutLogEvents"
    ]
    resources = ["arn:${data.aws_partition.current.partition}:logs:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:*"]
  }
}

resource "aws_iam_role_policy" "lambda_runtime" {
  name   = "${local.name_prefix}-lambda-runtime"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda_runtime.json
}

data "aws_iam_policy_document" "bedrock_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["bedrock.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }

    condition {
      test     = "ArnLike"
      variable = "AWS:SourceArn"
      values = [
        "arn:${data.aws_partition.current.partition}:bedrock:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:agent/*",
        "arn:${data.aws_partition.current.partition}:bedrock:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:flow/*"
      ]
    }
  }
}

resource "aws_iam_role" "bedrock_agent" {
  name               = "${local.name_prefix}-bedrock-agent-role"
  assume_role_policy = data.aws_iam_policy_document.bedrock_assume_role.json
}

data "aws_iam_policy_document" "bedrock_agent_runtime" {
  statement {
    actions = [
      "bedrock:InvokeModel",
      "bedrock:InvokeModelWithResponseStream"
    ]
    resources = ["*"]
  }

  statement {
    actions   = ["lambda:InvokeFunction"]
    resources = [aws_lambda_function.runtime["action_dispatcher"].arn]
  }

  statement {
    actions = [
      "bedrock:GetAgentAlias",
      "bedrock:InvokeAgent"
    ]
    resources = [
      "arn:${data.aws_partition.current.partition}:bedrock:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:agent/*",
      "arn:${data.aws_partition.current.partition}:bedrock:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:agent-alias/*"
    ]
  }
}

resource "aws_iam_role_policy" "bedrock_agent_runtime" {
  name   = "${local.name_prefix}-bedrock-agent-runtime"
  role   = aws_iam_role.bedrock_agent.id
  policy = data.aws_iam_policy_document.bedrock_agent_runtime.json
}

resource "aws_iam_role" "bedrock_flow" {
  name               = "${local.name_prefix}-bedrock-flow-role"
  assume_role_policy = data.aws_iam_policy_document.bedrock_assume_role.json
}

data "aws_iam_policy_document" "bedrock_flow_runtime" {
  statement {
    actions = ["lambda:InvokeFunction"]
    resources = [
      aws_lambda_function.runtime["router"].arn,
      aws_lambda_function.runtime["analytics_processor"].arn,
      aws_lambda_function.runtime["report_publisher"].arn
    ]
  }

  statement {
    actions   = ["bedrock:InvokeAgent"]
    resources = [aws_bedrockagent_agent_alias.supervisor.agent_alias_arn]
  }
}

resource "aws_iam_role_policy" "bedrock_flow_runtime" {
  name   = "${local.name_prefix}-bedrock-flow-runtime"
  role   = aws_iam_role.bedrock_flow.id
  policy = data.aws_iam_policy_document.bedrock_flow_runtime.json
}
