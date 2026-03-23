(function () {
  'use strict';

  /**
   * Broad AWS service catalog for browser SDK v2 scanning.
   * Each entry: sdkClass = AWS SDK constructor name; apis called with {} (failures per call are non-fatal).
   * global: true => scan us-east-1 only; region: "x" => that region only.
   */
  window.AWS_SCAN_CONFIG = {
    /** Max services scanning at the same time. Higher = faster but more 429 / throttling risk. */
    concurrentServices: 8,
    /** Max regions scanned in parallel per service. */
    concurrentRegions: 12,
    /**
     * If at least one region succeeds with no API errors but others fail, retry each failing region once.
     * Skipped when every region fails (no evidence the service works in-browser).
     */
    retryFailedRegionsWhenPartialSuccess: true
  };

  /**
   * Per-request timeout: starts at baseMs; grows on timeout/throttle/network errors;
   * resets to baseMs after definitive AWS errors (access denied, validation, etc.).
   */
  window.AWS_TIMEOUT_CONFIG = {
    baseMs: 5000,
    maxMs: 20000,
    multiplier: 1.4,
    /** Retries for throttling / 429 / transient network (each attempt waits with backoff). */
    maxAttemptsPerApi: 4
  };

  /**
   * AWS services known to block browser CORS.
   * The scanner will skip these and report them as "CORS blocked" instead of wasting time.
   * Adjust this list based on your own observations.
   */
  /** True CORS failures with full SDK v2 browser bundle (see result-full.md). */
  window.AWS_CORS_BLOCKED_SERVICES = [
    'applicationcostprofiler',
    'applicationinsights',
    'chatbot',
    'chime',
    'datapipeline',
    'elastictranscoder',
    'fms',
    'freetier',
    'globalaccelerator',
    'importexport',
    'lightsail',
    'lookoutmetrics',
    'mediastore',
    'mediastoredata',
    'neptunedata',
    'networkmanager',
    'opsworks',
    'qbusiness',
    'qldb',
    'robomaker',
    'route53recoverycluster',
    'route53recoveryreadiness',
    's3',
    'sagemakergeospatial',
    'simpledb',
    'sms'
  ];

  /**
   * Non-inventory services: pricing, governance metadata, advisory APIs, etc.
   * Skipped during scans (not CORS-related). See plan / README for rationale.
   */
  window.AWS_EXCLUDED_SERVICES = [
    'artifact',
    'billingconductor',
    'bcmdataexports',
    'computeoptimizer',
    'controlcatalog',
    'controltower',
    'costexplorer',
    'costoptimizationhub',
    'cognitosync',
    'cur',
    'customerprofiles',
    'health',
    'lakeformation',
    'mturk',
    'pricing',
    'resourceexplorer2',
    'resourcegroupstaggingapi',
    'resiliencehub',
    'savingsplans',
    'servicecatalogappregistry',
    'servicequotas',
    'sso',
    'ssoadmin',
    'sts',
    'support',
    'supportapp',
    'taxsettings',
    'trustedadvisor',
    'wellarchitected'
  ];

  /** Top 25 high-value services for Quick scan (keys must exist in AWS_SERVICES). */
  window.AWS_QUICK_SCAN_KEYS = [
    'ec2',
    'lambda',
    'rds',
    'dynamodb',
    'iam',
    'kms',
    'sns',
    'sqs',
    'ecs',
    'eks',
    'elasticache',
    'elbv2',
    'vpc',
    'cloudwatch',
    'cloudtrail',
    'secretsmanager',
    'ecr',
    'apigateway',
    'cloudformation',
    'route53',
    'cloudfront',
    'elasticbeanstalk',
    'emr',
    'stepfunctions',
    'guardduty',
    'securityhub',
    'backup',
    'sagemaker',
    'wafv2',
    'inspector2',
    'opensearch',
    'bedrock',
    'configservice',
    'ssm',
    'efs',
    'fsx',
    'glue',
    'eventbridge'
  ];

  window.AWS_SERVICES = {
    acm: {
      name: 'ACM Certificates',
      category: 'Security',
      global: true,
      sdkClass: 'ACM',
      apis: ['listCertificates']
    },
    appmesh: {
      name: 'App Mesh',
      category: 'Networking',
      global: false,
      sdkClass: 'AppMesh',
      apis: ['listMeshes']
    },
    amplify: {
      name: 'Amplify Apps',
      category: 'Developer',
      global: false,
      sdkClass: 'Amplify',
      apis: ['listApps']
    },
    apigateway: {
      name: 'API Gateway (REST)',
      category: 'Networking',
      global: false,
      sdkClass: 'APIGateway',
      apis: ['getRestApis', 'getDomainNames', 'getApiKeys', 'getClientCertificates']
    },
    apigatewayv2: {
      name: 'API Gateway HTTP/WebSocket',
      category: 'Networking',
      global: false,
      sdkClass: 'ApiGatewayV2',
      apis: ['getApis', 'getDomainNames']
    },
    athena: {
      name: 'Athena',
      category: 'Analytics',
      global: false,
      sdkClass: 'Athena',
      apis: ['listWorkGroups', 'listDataCatalogs', 'listNamedQueries']
    },
    autoscaling: {
      name: 'EC2 Auto Scaling',
      category: 'Compute',
      global: false,
      sdkClass: 'AutoScaling',
      apis: ['describeAutoScalingGroups', 'describeLaunchConfigurations', 'describePolicies', 'describeScheduledActions']
    },
    backup: {
      name: 'AWS Backup',
      category: 'Storage',
      global: false,
      sdkClass: 'Backup',
      apis: ['listBackupVaults', 'listBackupPlans', 'listFrameworks']
    },
    batch: {
      name: 'Batch',
      category: 'Compute',
      global: false,
      sdkClass: 'Batch',
      apis: ['describeJobQueues', 'describeComputeEnvironments', 'describeJobDefinitions']
    },
    cloudformation: {
      name: 'CloudFormation',
      category: 'Management',
      global: false,
      sdkClass: 'CloudFormation',
      apis: ['listStacks', 'listStackSets']
    },
    cloudfront: {
      name: 'CloudFront',
      category: 'Networking',
      global: true,
      sdkClass: 'CloudFront',
      apis: ['listDistributions', 'listStreamingDistributions', 'listCloudFrontOriginAccessIdentities']
    },
    cloudhsmv2: {
      name: 'CloudHSM v2',
      category: 'Security',
      global: false,
      sdkClass: 'CloudHSMV2',
      apis: ['describeClusters']
    },
    cloudsearch: {
      name: 'CloudSearch',
      category: 'Analytics',
      global: false,
      sdkClass: 'CloudSearch',
      apis: ['describeDomains']
    },
    cloudtrail: {
      name: 'CloudTrail',
      category: 'Management',
      global: false,
      sdkClass: 'CloudTrail',
      apis: ['describeTrails', 'listTrails']
    },
    cloudwatch: {
      name: 'CloudWatch',
      category: 'Monitoring',
      global: false,
      sdkClass: 'CloudWatch',
      apis: ['describeAlarms', 'listDashboards']
    },
    cloudwatchevents: {
      name: 'CloudWatch Events / EventBridge',
      category: 'Integration',
      global: false,
      sdkClass: 'CloudWatchEvents',
      apis: ['listRules', 'listEventBuses']
    },
    cloudwatchlogs: {
      name: 'CloudWatch Logs',
      category: 'Monitoring',
      global: false,
      sdkClass: 'CloudWatchLogs',
      apis: ['describeLogGroups', 'describeExportTasks', 'describeDestinations', 'describeMetricFilters']
    },
    codeartifact: {
      name: 'CodeArtifact',
      category: 'Developer',
      global: false,
      sdkClass: 'CodeArtifact',
      apis: ['listDomains']
    },
    codebuild: {
      name: 'CodeBuild',
      category: 'Developer',
      global: false,
      sdkClass: 'CodeBuild',
      apis: ['listProjects', 'listBuildBatches', 'listCuratedEnvironmentImages']
    },
    codecommit: {
      name: 'CodeCommit',
      category: 'Developer',
      global: false,
      sdkClass: 'CodeCommit',
      apis: ['listRepositories']
    },
    codedeploy: {
      name: 'CodeDeploy',
      category: 'Developer',
      global: false,
      sdkClass: 'CodeDeploy',
      apis: ['listApplications', 'listGitHubAccountTokenNames', 'listDeploymentConfigs']
    },
    codepipeline: {
      name: 'CodePipeline',
      category: 'Developer',
      global: false,
      sdkClass: 'CodePipeline',
      apis: ['listPipelines']
    },
    cognitoidentity: {
      name: 'Cognito Identity',
      category: 'Security',
      global: false,
      sdkClass: 'CognitoIdentity',
      apis: [{ api: 'listIdentityPools', params: { MaxResults: 20 } }]
    },
    cognitoidentityserviceprovider: {
      name: 'Cognito User Pools',
      category: 'Security',
      global: false,
      sdkClass: 'CognitoIdentityServiceProvider',
      apis: [{ api: 'listUserPools', params: { MaxResults: 20 } }]
    },
    comprehend: {
      name: 'Comprehend',
      category: 'ML',
      global: false,
      sdkClass: 'Comprehend',
      apis: ['listDocumentClassifiers']
    },
    configservice: {
      name: 'AWS Config',
      category: 'Management',
      global: false,
      sdkClass: 'ConfigService',
      apis: [
        'describeConfigRules',
        'describeConfigurationRecorders',
        'describeDeliveryChannels',
        'describeConfigurationAggregators'
      ]
    },
    connect: {
      name: 'Amazon Connect',
      category: 'Business',
      global: false,
      sdkClass: 'Connect',
      apis: ['listInstances']
    },
    cur: {
      name: 'Cost and Usage Report',
      category: 'Management',
      global: false,
      region: 'us-east-1',
      sdkClass: 'CUR',
      apis: ['describeReportDefinitions']
    },
    datapipeline: {
      name: 'Data Pipeline',
      category: 'Analytics',
      global: false,
      sdkClass: 'DataPipeline',
      apis: ['listPipelines']
    },
    dax: {
      name: 'DynamoDB Accelerator (DAX)',
      category: 'Database',
      global: false,
      sdkClass: 'DAX',
      apis: ['describeClusters', 'describeDefaultParameters']
    },
    devicefarm: {
      name: 'Device Farm',
      category: 'Developer',
      global: false,
      region: 'us-west-2',
      sdkClass: 'DeviceFarm',
      apis: ['listProjects', 'listVPCEConfigurations']
    },
    directconnect: {
      name: 'Direct Connect',
      category: 'Networking',
      global: false,
      sdkClass: 'DirectConnect',
      apis: ['describeConnections', 'describeLags', 'describeVirtualGateways', 'describeVirtualInterfaces']
    },
    dlm: {
      name: 'DLM',
      category: 'Storage',
      global: false,
      sdkClass: 'DLM',
      apis: ['getLifecyclePolicies']
    },
    dms: {
      name: 'Database Migration Service',
      category: 'Database',
      global: false,
      sdkClass: 'DMS',
      apis: ['describeReplicationInstances', 'describeEndpoints', 'describeReplicationSubnetGroups']
    },
    docdb: {
      name: 'DocumentDB',
      category: 'Database',
      global: false,
      sdkClass: 'DocDB',
      apis: ['describeDBInstances', 'describeDBClusters']
    },
    ds: {
      name: 'Directory Service',
      category: 'Security',
      global: false,
      sdkClass: 'DirectoryService',
      apis: ['describeDirectories', 'describeTrusts']
    },
    dynamodb: {
      name: 'DynamoDB',
      category: 'Database',
      global: false,
      sdkClass: 'DynamoDB',
      apis: ['listTables', 'listBackups', 'listGlobalTables', 'listContributorInsights']
    },
    dynamodbstreams: {
      name: 'DynamoDB Streams',
      category: 'Database',
      global: false,
      sdkClass: 'DynamoDBStreams',
      apis: ['listStreams']
    },
    ec2: {
      name: 'EC2 Compute',
      category: 'Compute',
      global: false,
      sdkClass: 'EC2',
      apis: [
        'describeInstances',
        'describeAddresses',
        'describeNatGateways',
        'describeInternetGateways',
        'describeVolumes',
        { api: 'describeSnapshots', params: { OwnerIds: ['self'] } },
        'describeNetworkAcls',
        'describeRouteTables',
        'describeVpcPeeringConnections',
        'describeTransitGateways',
        'describeNetworkInterfaces'
      ]
    },
    vpc: {
      name: 'VPC (EC2 networking)',
      category: 'Networking',
      global: false,
      sdkClass: 'EC2',
      apis: ['describeVpcs', 'describeSubnets', 'describeSecurityGroups']
    },
    ecr: {
      name: 'ECR',
      category: 'Compute',
      global: false,
      sdkClass: 'ECR',
      apis: ['describeRepositories', 'describeRegistry']
    },
    ecs: {
      name: 'ECS',
      category: 'Compute',
      global: false,
      sdkClass: 'ECS',
      apis: ['listClusters', 'listTaskDefinitions', 'listAccountSettings']
    },
    efs: {
      name: 'EFS',
      category: 'Storage',
      global: false,
      sdkClass: 'EFS',
      apis: ['describeFileSystems', 'describeAccessPoints']
    },
    eks: {
      name: 'EKS',
      category: 'Compute',
      global: false,
      sdkClass: 'EKS',
      apis: ['listClusters', 'listNodegroups', 'listAddons']
    },
    elasticache: {
      name: 'ElastiCache',
      category: 'Database',
      global: false,
      sdkClass: 'ElastiCache',
      apis: ['describeCacheClusters', 'describeReplicationGroups', 'describeCacheSubnetGroups']
    },
    elasticbeanstalk: {
      name: 'Elastic Beanstalk',
      category: 'Compute',
      global: false,
      sdkClass: 'ElasticBeanstalk',
      apis: ['describeApplications', 'describeEnvironments']
    },
    elastictranscoder: {
      name: 'Elastic Transcoder',
      category: 'Media',
      global: false,
      sdkClass: 'ElasticTranscoder',
      apis: ['listPipelines', 'listPresets']
    },
    elb: {
      name: 'ELB Classic',
      category: 'Networking',
      global: false,
      sdkClass: 'ELB',
      apis: ['describeLoadBalancers']
    },
    elbv2: {
      name: 'ELB v2 (ALB/NLB)',
      category: 'Networking',
      global: false,
      sdkClass: 'ELBv2',
      apis: ['describeLoadBalancers', 'describeTargetGroups']
    },
    emr: {
      name: 'EMR',
      category: 'Analytics',
      global: false,
      sdkClass: 'EMR',
      apis: ['listClusters', 'listSecurityConfigurations']
    },
    es: {
      name: 'OpenSearch / Elasticsearch Service',
      category: 'Analytics',
      global: false,
      sdkClass: 'ES',
      apis: ['listDomainNames']
    },
    eventbridge: {
      name: 'EventBridge',
      category: 'Integration',
      global: false,
      sdkClass: 'EventBridge',
      apis: ['listEventBuses', 'listRules', 'listArchives', 'listConnections']
    },
    firehose: {
      name: 'Kinesis Firehose',
      category: 'Analytics',
      global: false,
      sdkClass: 'Firehose',
      apis: ['listDeliveryStreams']
    },
    fsx: {
      name: 'FSx',
      category: 'Storage',
      global: false,
      sdkClass: 'FSx',
      apis: ['describeFileSystems', 'describeBackups']
    },
    glacier: {
      name: 'S3 Glacier',
      category: 'Storage',
      global: false,
      sdkClass: 'Glacier',
      apis: ['listVaults']
    },
    glue: {
      name: 'Glue',
      category: 'Analytics',
      global: false,
      sdkClass: 'Glue',
      apis: ['getDatabases', 'getCrawlers', 'getJobs', 'getTriggers', 'getDevEndpoints']
    },
    greengrass: {
      name: 'IoT Greengrass',
      category: 'IoT',
      global: false,
      sdkClass: 'Greengrass',
      apis: ['listGroups']
    },
    guardduty: {
      name: 'GuardDuty',
      category: 'Security',
      global: false,
      sdkClass: 'GuardDuty',
      apis: ['listDetectors']
    },
    iam: {
      name: 'IAM',
      category: 'Security',
      global: true,
      sdkClass: 'IAM',
      apis: ['listUsers', 'listRoles', 'listPolicies', 'listGroups', 'listSAMLProviders', 'listOpenIDConnectProviders']
    },
    inspector: {
      name: 'Inspector (classic)',
      category: 'Security',
      global: false,
      sdkClass: 'Inspector',
      apis: ['listAssessmentTargets', 'listRulesPackages', 'listAssessmentRuns']
    },
    iot: {
      name: 'IoT Core',
      category: 'IoT',
      global: false,
      sdkClass: 'Iot',
      apis: ['listThings', 'listPolicies', 'listThingGroups', 'listJobs', 'listCertificates']
    },
    kafka: {
      name: 'MSK (Kafka)',
      category: 'Analytics',
      global: false,
      sdkClass: 'Kafka',
      apis: ['listClusters', 'listConfigurations']
    },
    kinesis: {
      name: 'Kinesis Data Streams',
      category: 'Analytics',
      global: false,
      sdkClass: 'Kinesis',
      apis: ['listStreams', 'describeLimits']
    },
    kinesisanalyticsv2: {
      name: 'Kinesis Data Analytics',
      category: 'Analytics',
      global: false,
      sdkClass: 'KinesisAnalyticsV2',
      apis: ['listApplications']
    },
    kinesisvideo: {
      name: 'Kinesis Video',
      category: 'Media',
      global: false,
      sdkClass: 'KinesisVideo',
      apis: ['listStreams']
    },
    kms: {
      name: 'KMS',
      category: 'Security',
      global: false,
      sdkClass: 'KMS',
      apis: ['listKeys', 'listAliases']
    },
    lambda: {
      name: 'Lambda',
      category: 'Compute',
      global: false,
      sdkClass: 'Lambda',
      apis: ['listFunctions', 'listEventSourceMappings', 'listLayers', 'listCodeSigningConfigs']
    },
    lexmodels: {
      name: 'Lex (models)',
      category: 'ML',
      global: false,
      sdkClass: 'LexModelBuildingService',
      apis: ['getBots', 'getIntents', 'getSlotTypes']
    },
    licensemanager: {
      name: 'License Manager',
      category: 'Management',
      global: false,
      sdkClass: 'LicenseManager',
      apis: ['listLicenseConfigurations']
    },
    lightsail: {
      name: 'Lightsail',
      category: 'Compute',
      global: false,
      sdkClass: 'Lightsail',
      apis: ['getInstances', 'getLoadBalancers', 'getRelationalDatabases', 'getBuckets']
    },
    macie2: {
      name: 'Macie',
      category: 'Security',
      global: false,
      sdkClass: 'Macie2',
      apis: ['listClassificationJobs', 'describeBuckets']
    },
    mediaconnect: {
      name: 'MediaConnect',
      category: 'Media',
      global: false,
      sdkClass: 'MediaConnect',
      apis: ['listBridges', 'listFlows', 'listGateways']
    },
    mediastore: {
      name: 'MediaStore',
      category: 'Media',
      global: false,
      sdkClass: 'MediaStore',
      apis: ['listContainers']
    },
    mq: {
      name: 'Amazon MQ',
      category: 'Integration',
      global: false,
      sdkClass: 'MQ',
      apis: ['listBrokers', 'listConfigurations']
    },
    mwaa: {
      name: 'MWAA (Managed Airflow)',
      category: 'Analytics',
      global: false,
      sdkClass: 'MWAA',
      apis: ['listEnvironments']
    },
    neptune: {
      name: 'Neptune',
      category: 'Database',
      global: false,
      sdkClass: 'Neptune',
      apis: ['describeDBInstances', 'describeDBClusters']
    },
    opsworks: {
      name: 'OpsWorks',
      category: 'Management',
      global: false,
      sdkClass: 'OpsWorks',
      apis: ['describeStacks', 'describeUserProfiles']
    },
    organizations: {
      name: 'Organizations',
      category: 'Management',
      global: true,
      sdkClass: 'Organizations',
      apis: ['describeOrganization', 'listRoots', 'listAccounts', 'listPolicies']
    },
    pinpoint: {
      name: 'Pinpoint',
      category: 'Business',
      global: false,
      sdkClass: 'Pinpoint',
      apis: ['getApps']
    },
    polly: {
      name: 'Polly',
      category: 'ML',
      global: false,
      sdkClass: 'Polly',
      apis: ['listLexicons', 'describeVoices']
    },
    qldb: {
      name: 'QLDB',
      category: 'Database',
      global: false,
      sdkClass: 'QLDB',
      apis: ['listLedgers']
    },
    rds: {
      name: 'RDS',
      category: 'Database',
      global: false,
      sdkClass: 'RDS',
      apis: [
        'describeDBInstances',
        'describeDBClusters',
        'describeDBParameterGroups',
        'describeDBSubnetGroups',
        'describeDBSnapshots',
        'describeEventSubscriptions',
        'describeOptionGroups'
      ]
    },
    redshift: {
      name: 'Redshift',
      category: 'Database',
      global: false,
      sdkClass: 'Redshift',
      apis: [
        'describeClusters',
        'describeClusterSubnetGroups',
        'describeClusterSnapshots',
        'describeEventSubscriptions',
        'describeHsmConfigurations'
      ]
    },
    rekognition: {
      name: 'Rekognition',
      category: 'ML',
      global: false,
      sdkClass: 'Rekognition',
      apis: ['listCollections', 'listStreamProcessors']
    },
    resourcegroups: {
      name: 'Resource Groups',
      category: 'Management',
      global: false,
      sdkClass: 'ResourceGroups',
      apis: ['listGroups']
    },
    robomaker: {
      name: 'RoboMaker',
      category: 'Robotics',
      global: false,
      sdkClass: 'RoboMaker',
      apis: ['listRobots', 'listSimulationJobs', 'listDeploymentJobs']
    },
    route53: {
      name: 'Route 53 DNS',
      category: 'Networking',
      global: true,
      sdkClass: 'Route53',
      apis: ['listHostedZones', 'listHealthChecks', 'listTrafficPolicies', 'listQueryLoggingConfigs']
    },
    route53domains: {
      name: 'Route 53 Domains',
      category: 'Networking',
      global: false,
      region: 'us-east-1',
      sdkClass: 'Route53Domains',
      apis: ['listDomains', 'listOperations']
    },
    route53resolver: {
      name: 'Route 53 Resolver',
      category: 'Networking',
      global: false,
      sdkClass: 'Route53Resolver',
      apis: ['listResolverEndpoints', 'listResolverRules', 'listResolverRuleAssociations']
    },
    s3: {
      name: 'S3',
      category: 'Storage',
      global: true,
      sdkClass: 'S3',
      apis: ['listBuckets']
    },
    sagemaker: {
      name: 'SageMaker',
      category: 'ML',
      global: false,
      sdkClass: 'SageMaker',
      apis: [
        'listNotebookInstances',
        'listTrainingJobs',
        'listModels',
        'listEndpoints',
        'listHyperParameterTuningJobs',
        'listProcessingJobs'
      ]
    },
    secretsmanager: {
      name: 'Secrets Manager',
      category: 'Security',
      global: false,
      sdkClass: 'SecretsManager',
      apis: ['listSecrets']
    },
    securityhub: {
      name: 'Security Hub',
      category: 'Security',
      global: false,
      sdkClass: 'SecurityHub',
      apis: ['describeHub', 'describeStandards', 'listEnabledProductsForImport']
    },
    serverlessapplicationrepository: {
      name: 'Serverless App Repository',
      category: 'Developer',
      global: false,
      sdkClass: 'ServerlessApplicationRepository',
      apis: ['listApplications']
    },
    servicediscovery: {
      name: 'Cloud Map',
      category: 'Networking',
      global: false,
      sdkClass: 'ServiceDiscovery',
      apis: ['listNamespaces', 'listServices']
    },
    servicecatalog: {
      name: 'Service Catalog',
      category: 'Management',
      global: false,
      sdkClass: 'ServiceCatalog',
      apis: ['listPortfolios', 'searchProductsAsAdmin']
    },
    ses: {
      name: 'SES',
      category: 'Messaging',
      global: false,
      sdkClass: 'SES',
      apis: ['listIdentities', 'listConfigurationSets', 'listTemplates']
    },
    shield: {
      name: 'Shield',
      category: 'Security',
      global: true,
      sdkClass: 'Shield',
      apis: ['describeSubscription', 'listProtections', 'listAttacks']
    },
    snowball: {
      name: 'Snowball',
      category: 'Storage',
      global: false,
      sdkClass: 'Snowball',
      apis: ['listJobs', 'describeAddresses']
    },
    sns: {
      name: 'SNS',
      category: 'Messaging',
      global: false,
      sdkClass: 'SNS',
      apis: ['listTopics', 'listSubscriptions', 'listPlatformApplications']
    },
    sqs: {
      name: 'SQS',
      category: 'Messaging',
      global: false,
      sdkClass: 'SQS',
      apis: ['listQueues']
    },
    ssm: {
      name: 'Systems Manager',
      category: 'Management',
      global: false,
      sdkClass: 'SSM',
      apis: [
        'describeParameters',
        'describeInstanceInformation',
        'listDocuments',
        'listAssociations',
        'describeMaintenanceWindows'
      ]
    },
    stepfunctions: {
      name: 'Step Functions',
      category: 'Integration',
      global: false,
      sdkClass: 'StepFunctions',
      apis: ['listStateMachines', 'listActivities']
    },
    storagegateway: {
      name: 'Storage Gateway',
      category: 'Storage',
      global: false,
      sdkClass: 'StorageGateway',
      apis: ['listGateways', 'listFileShares', 'listVolumes']
    },
    swf: {
      name: 'SWF',
      category: 'Integration',
      global: false,
      sdkClass: 'SWF',
      apis: [{ api: 'listDomains', params: { registrationStatus: 'REGISTERED' } }]
    },
    transcribeservice: {
      name: 'Transcribe',
      category: 'ML',
      global: false,
      sdkClass: 'TranscribeService',
      apis: ['listTranscriptionJobs', 'listVocabularies']
    },
    transfer: {
      name: 'Transfer Family',
      category: 'Transfer',
      global: false,
      sdkClass: 'Transfer',
      apis: ['listServers', 'listConnectors']
    },
    waf: {
      name: 'WAF Classic',
      category: 'Security',
      global: false,
      sdkClass: 'WAF',
      apis: ['listWebACLs', 'listRules', 'listByteMatchSets']
    },
    wafv2: {
      name: 'WAFv2',
      category: 'Security',
      global: false,
      sdkClass: 'WAFV2',
      apis: [
        { api: 'listWebACLs', params: { Scope: 'REGIONAL' } },
        { api: 'listIPSets', params: { Scope: 'REGIONAL' } },
        { api: 'listRuleGroups', params: { Scope: 'REGIONAL' } }
      ]
    },
    workspaces: {
      name: 'WorkSpaces',
      category: 'End User',
      global: false,
      sdkClass: 'WorkSpaces',
      apis: ['describeWorkspaces', 'describeWorkspaceBundles', 'describeWorkspaceDirectories']
    },
    xray: {
      name: 'X-Ray',
      category: 'Developer',
      global: false,
      sdkClass: 'XRay',
      apis: ['getSamplingRules', 'getEncryptionConfig']
    }
  };
})();
