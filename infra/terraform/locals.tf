locals {
  name_prefix = "${var.project_name}-${var.environment}"

  lambda_environment = {
    ALLOW_SIMULATED_API         = tostring(var.allow_simulated_api)
    EDD_API_BASE_URL            = var.domain_api_base_urls.edd
    XSHIP_REPORT_API_BASE_URL   = var.domain_api_base_urls.xship_report
    XSHIP_DOWNLOAD_API_BASE_URL = var.domain_api_base_urls.xship_download
    RELATIONSHIP_API_BASE_URL   = var.domain_api_base_urls.relationship
    REPORT_CALLBACK_URL         = var.report_callback_url
  }

  lambda_functions = {
    router = {
      name        = "router"
      handler     = "src/lambdas/router.handler"
      description = "Normalizes user prompt and routes to the target domain/use case."
      timeout     = 30
    }
    action_dispatcher = {
      name        = "action-dispatcher"
      handler     = "src/lambdas/action-dispatcher.handler"
      description = "Fulfills Bedrock action group calls and orchestrates domain API steps."
      timeout     = 120
    }
    analytics_processor = {
      name        = "analytics-processor"
      handler     = "src/lambdas/analytics-processor.handler"
      description = "Converts raw task results into report-ready analytics."
      timeout     = 60
    }
    report_publisher = {
      name        = "report-publisher"
      handler     = "src/lambdas/report-publisher.handler"
      description = "Renders and delivers final reports."
      timeout     = 60
    }
  }

  domain_agents = {
    edd = {
      name                     = "EddTaskAgent"
      alias_name               = "edd-prod"
      action_group_name        = "EddActions"
      schema_path              = "${path.module}/../../bedrock/action-groups/edd.openapi.yaml"
      instruction              = "Handle only EDD use cases: eddSummaryReport, eddExportSummaryReport, eddDetailReport, eddExportDetailReport, and eddExportDetailInternal. Use the exact selected operation and preserve structured task results for analytics."
      collaborator_instruction = "Handle only EDD report and export tasks."
    }
    xship_report = {
      name                     = "XShipReportTaskAgent"
      alias_name               = "xship-report-prod"
      action_group_name        = "XShipReportActions"
      schema_path              = "${path.module}/../../bedrock/action-groups/xship-report.openapi.yaml"
      instruction              = "Handle only XShipReport use cases: XShipInstitution, XshipWaiver, XShipFeeDetail, XShipFeeSummary, XShipFee, and currentQuarter. Preserve all component results for analytics."
      collaborator_instruction = "Handle only XShip report tasks."
    }
    xship_download = {
      name                     = "XShipDownloadTaskAgent"
      alias_name               = "xship-download-prod"
      action_group_name        = "XShipDownloadActions"
      schema_path              = "${path.module}/../../bedrock/action-groups/xship-download.openapi.yaml"
      instruction              = "Handle only XShipDownload use cases: xshipDownload-ActivityAba, XshipDownload-ActivityAbaRollup, XshipDownload ActivityZone, and xshipDownload-Criteria-Period. Return artifact metadata instead of large file contents."
      collaborator_instruction = "Handle only XShip download and extract tasks."
    }
    relationship = {
      name                     = "RelationshipTaskAgent"
      alias_name               = "relationship-prod"
      action_group_name        = "RelationshipActions"
      schema_path              = "${path.module}/../../bedrock/action-groups/relationship.openapi.yaml"
      instruction              = "Handle only Relationship use cases: xshiFileABAGroup and xshiFileABA. Keep relationship identifiers attached to each result."
      collaborator_instruction = "Handle only Relationship file tasks."
    }
  }
}
