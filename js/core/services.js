(function () {
  'use strict';

  /**
   * Phase 1 AWS service catalog. sdkClass is the AWS SDK v2 constructor name.
   * ECS uses listClusters only (listServices requires a cluster ARN).
   */
  window.AWS_SERVICES = {
    ec2: {
      name: 'EC2 Instances',
      category: 'Compute',
      global: false,
      sdkClass: 'EC2',
      apis: ['describeInstances']
    },
    lambda: {
      name: 'Lambda Functions',
      category: 'Compute',
      global: false,
      sdkClass: 'Lambda',
      apis: ['listFunctions']
    },
    rds: {
      name: 'RDS Databases',
      category: 'Database',
      global: false,
      sdkClass: 'RDS',
      apis: ['describeDBInstances', 'describeDBClusters']
    },
    dynamodb: {
      name: 'DynamoDB Tables',
      category: 'Database',
      global: false,
      sdkClass: 'DynamoDB',
      apis: ['listTables']
    },
    s3: {
      name: 'S3 Buckets',
      category: 'Storage',
      global: true,
      sdkClass: 'S3',
      apis: ['listBuckets']
    },
    iam: {
      name: 'IAM',
      category: 'Security',
      global: true,
      sdkClass: 'IAM',
      apis: ['listUsers', 'listRoles', 'listPolicies']
    },
    cloudtrail: {
      name: 'CloudTrail',
      category: 'Management',
      global: false,
      sdkClass: 'CloudTrail',
      apis: ['describeTrails']
    },
    vpc: {
      name: 'VPC',
      category: 'Networking',
      global: false,
      sdkClass: 'EC2',
      apis: ['describeVpcs', 'describeSubnets', 'describeSecurityGroups']
    },
    ecs: {
      name: 'ECS',
      category: 'Compute',
      global: false,
      sdkClass: 'ECS',
      apis: ['listClusters']
    },
    sqs: {
      name: 'SQS Queues',
      category: 'Messaging',
      global: false,
      sdkClass: 'SQS',
      apis: ['listQueues']
    },
    sns: {
      name: 'SNS Topics',
      category: 'Messaging',
      global: false,
      sdkClass: 'SNS',
      apis: ['listTopics']
    },
    kms: {
      name: 'KMS Keys',
      category: 'Security',
      global: false,
      sdkClass: 'KMS',
      apis: ['listKeys']
    },
    route53: {
      name: 'Route 53',
      category: 'Networking',
      global: true,
      sdkClass: 'Route53',
      apis: ['listHostedZones']
    },
    cloudfront: {
      name: 'CloudFront',
      category: 'Networking',
      global: true,
      sdkClass: 'CloudFront',
      apis: ['listDistributions']
    },
    cloudwatch: {
      name: 'CloudWatch Alarms',
      category: 'Monitoring',
      global: false,
      sdkClass: 'CloudWatch',
      apis: ['describeAlarms']
    }
  };
})();
