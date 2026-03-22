(function () {
  'use strict';

  var FALLBACK_REGIONS = [
    'us-east-1',
    'us-east-2',
    'us-west-1',
    'us-west-2',
    'eu-west-1',
    'eu-central-1',
    'ap-southeast-1',
    'ap-northeast-1'
  ];

  function AWSScanner() {
    this.regions = [];
    this.results = {};
    this.accountInfo = null;
    this.scanTiming = null;
    this.onProgress = null;
  }

  AWSScanner.prototype.validateCredentials = function (credentials) {
    if (!credentials || !credentials.accessKeyId || !credentials.secretAccessKey) {
      throw new Error('AWS Access Key ID and Secret Access Key are required');
    }
  };

  AWSScanner.prototype.initSDK = function (credentials, region) {
    if (typeof AWS === 'undefined') {
      throw new Error('AWS SDK not loaded');
    }
    region = region || 'us-east-1';
    AWS.config.update({
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
      sessionToken: credentials.sessionToken || undefined,
      region: region
    });
  };

  /**
   * Real STS check — not simulated.
   */
  AWSScanner.prototype.testConnection = async function (credentials) {
    try {
      this.validateCredentials(credentials);
      this.initSDK(credentials, 'us-east-1');
      var sts = new AWS.STS();
      var identity = await sts.getCallerIdentity().promise();
      this.accountInfo = {
        accountId: identity.Account,
        userId: identity.UserId,
        arn: identity.Arn
      };
      return { success: true, accountInfo: this.accountInfo };
    } catch (error) {
      return {
        success: false,
        error: error.message || String(error)
      };
    }
  };

  AWSScanner.prototype.discoverRegions = async function () {
    try {
      var ec2 = new AWS.EC2({ region: 'us-east-1' });
      var data = await ec2.describeRegions().promise();
      var names = (data.Regions || [])
        .map(function (r) {
          return r.RegionName;
        })
        .filter(Boolean)
        .sort();
      if (names.length > 0) {
        this.regions = names;
        return;
      }
    } catch (e) {
      console.warn('Region discovery failed, using fallback list:', e);
    }
    this.regions = FALLBACK_REGIONS.slice();
  };

  AWSScanner.prototype.getRegionsForService = function (serviceKey, def) {
    if (def.global) {
      return ['us-east-1'];
    }
    if (def.region) {
      return [def.region];
    }
    var skip = def.skip_regions || [];
    return this.regions.filter(function (r) {
      return skip.indexOf(r) === -1;
    });
  };

  AWSScanner.prototype.extractResources = function (response, api) {
    if (!response || typeof response !== 'object') {
      return response;
    }
    if (response.TableNames) {
      return response.TableNames;
    }
    if (response.QueueUrls) {
      return response.QueueUrls;
    }
    if (response.trailList) {
      return response.trailList;
    }
    if (response.DistributionList && response.DistributionList.Items) {
      return response.DistributionList.Items;
    }
    if (response.clusterArns) {
      return response.clusterArns;
    }

    var resourceKeys = [
      'DocumentClassifierSummaries',
      'DomainStatusList',
      'Protections',
      'meshes',
      'bots',
      'Applications',
      'CertificateSummaryList',
      'CertificateList',
      'BackupVaultList',
      'BackupPlansList',
      'BackupSelectionsList',
      'StackSummaries',
      'StackSetSummaries',
      'VaultList',
      'Keys',
      'Aliases',
      'SecretList',
      'Repositories',
      'FileSystems',
      'StreamNames',
      'Streams',
      'NotebookInstances',
      'TrainingJobSummaries',
      'ModelSummaries',
      'Endpoints',
      'HyperParameterTuningJobSummaries',
      'ProcessingJobSummaries',
      'DomainStatusList',
      'DomainNames',
      'DomainNameList',
      'ResolverEndpoints',
      'ResolverRules',
      'ResolverRuleAssociations',
      'Bots',
      'Intents',
      'SlotTypes',
      'EventBuses',
      'Connections',
      'Archives',
      'StateMachines',
      'Activities',
      'DeliveryStreamNames',
      'Projects',
      'Applications',
      'Pipelines',
      'Vaults',
      'Databases',
      'Crawlers',
      'Jobs',
      'Triggers',
      'DevEndpoints',
      'DetectorIds',
      'WebACLs',
      'WebACLSummaries',
      'Rules',
      'ByteMatchSets',
      'Namespaces',
      'Services',
      'Portfolios',
      'ProductViewDetails',
      'ProductViewSummaries',
      'Identities',
      'ConfigurationSets',
      'Templates',
      'Subscriptions',
      'PlatformApplications',
      'Gateways',
      'FileSharesInfo',
      'Volumes',
      'Domains',
      'Operations',
      'Roots',
      'Accounts',
      'Policies',
      'Ledgers',
      'RobotSummaries',
      'SimulationJobSummaries',
      'DeploymentJobSummaries',
      'Lexicons',
      'Reservations',
      'Functions',
      'DBInstances',
      'DBClusters',
      'Buckets',
      'Users',
      'Roles',
      'Policies',
      'Groups',
      'Vpcs',
      'Subnets',
      'SecurityGroups',
      'Instances',
      'Items',
      'Tables',
      'Clusters',
      'Topics',
      'HostedZones',
      'HealthChecks',
      'MetricAlarms',
      'Alarms',
      'Distributions',
      'Rules',
      'Queues',
      'LogGroups',
      'RestApis',
      'Items',
      'ApiKeys',
      'ClientCertificates',
      'DomainNames',
      'WorkGroups',
      'NamedQueryIds',
      'DataCatalogsSummary',
      'AutoScalingGroups',
      'LaunchConfigurations',
      'Policies',
      'ScheduledActions',
      'JobQueues',
      'ComputeEnvironments',
      'JobDefinitionList',
      'ReplicationInstances',
      'Endpoints',
      'ReplicationSubnetGroups',
      'Directories',
      'Trusts',
      'BackupSummaries',
      'GlobalTables',
      'ContributorInsightsSummaries',
      'Addresses',
      'NatGateways',
      'InternetGateways',
      'Snapshots',
      'NetworkAcls',
      'RouteTables',
      'VpcPeeringConnections',
      'TransitGateways',
      'NetworkInterfaces',
      'CacheClusters',
      'ReplicationGroups',
      'CacheSubnetGroups',
      'EnvironmentDescriptions',
      'ApplicationDescriptions',
      'LoadBalancerDescriptions',
      'LoadBalancers',
      'TargetGroups',
      'SecurityConfigurations',
      'Bridges',
      'Flows',
      'GatewayList',
      'Brokers',
      'Configurations',
      'Environments',
      'Stacks',
      'UserProfiles',
      'Applications',
      'Bots',
      'Things',
      'Policies',
      'ThingGroups',
      'Jobs',
      'Certificates',
      'ClassificationJobs',
      'Buckets',
      'Servers',
      'Users',
      'Workspaces',
      'WorkspaceBundles',
      'WorkspaceDirectories',
      'SamplingRuleRecords',
      'TagLists',
      'Protections',
      'AttackSummaries',
      'JobsList',
      'AddressList',
      'ResourceGroups',
      'ResourceShareList',
      'Apps',
      'TranscriptionJobs',
      'Vocabularies',
      'Servers',
      'UsersList',
      'AssessmentTargets',
      'RulesPackages',
      'AssessmentRuns',
      'FirewallRuleGroups',
      'FirewallPolicies',
      'FirewallDomainLists',
      'FirewallRuleGroupAssociations',
      'buckets'
    ];

    for (var i = 0; i < resourceKeys.length; i++) {
      var key = resourceKeys[i];
      if (response[key]) {
        return response[key];
      }
    }

    return response;
  };

  AWSScanner.prototype.countResources = function (data) {
    if (data == null) {
      return 0;
    }
    if (Array.isArray(data)) {
      return data.length;
    }
    if (typeof data === 'object' && data.error) {
      return 0;
    }
    if (typeof data === 'object' && Array.isArray(data.TableNames)) {
      return data.TableNames.length;
    }
    return 0;
  };

  AWSScanner.prototype.scanServiceInRegion = async function (serviceKey, def, region) {
    var sdkRegion = region === 'global' ? 'us-east-1' : region;
    var ClientCtor = AWS[def.sdkClass];
    if (typeof ClientCtor !== 'function') {
      throw new Error('Unknown AWS SDK client: ' + def.sdkClass);
    }
    var client = new ClientCtor({ region: sdkRegion });
    var regionResult = {
      region: region,
      apis: {},
      errors: [],
      totalResources: 0
    };

    for (var i = 0; i < def.apis.length; i++) {
      var api = def.apis[i];
      try {
        var method = client[api];
        if (typeof method !== 'function') {
          throw new Error('API not found on client: ' + api);
        }
        var response = await method.call(client, {}).promise();
        var resources = this.extractResources(response, api);
        regionResult.apis[api] = resources;
        regionResult.totalResources += this.countResources(resources);
      } catch (err) {
        var msg = err.message || String(err);
        regionResult.apis[api] = { error: msg };
        regionResult.errors.push(api + ': ' + msg);
      }
    }

    return regionResult;
  };

  AWSScanner.prototype.getScanConfig = function () {
    var c = window.AWS_SCAN_CONFIG || {};
    return {
      concurrentServices: typeof c.concurrentServices === 'number' ? c.concurrentServices : 6,
      concurrentRegions: typeof c.concurrentRegions === 'number' ? c.concurrentRegions : 10
    };
  };

  AWSScanner.prototype.scanService = async function (serviceKey, def) {
    var regions = this.getRegionsForService(serviceKey, def);
    if (regions.length === 0) {
      this.results[serviceKey] = {
        name: def.name,
        category: def.category,
        regions: {},
        totalResources: 0,
        errors: ['No regions to scan']
      };
      return;
    }

    var regionBatch = this.getScanConfig().concurrentRegions;
    var serviceResult = {
      name: def.name,
      category: def.category,
      regions: {},
      totalResources: 0,
      errors: []
    };

    for (var start = 0; start < regions.length; start += regionBatch) {
      var slice = regions.slice(start, start + regionBatch);
      var settled = await Promise.allSettled(
        slice.map(
          function (r) {
            return this.scanServiceInRegion(serviceKey, def, r);
          }.bind(this)
        )
      );

      for (var j = 0; j < settled.length; j++) {
        var reg = slice[j];
        var outcome = settled[j];
        if (outcome.status === 'fulfilled') {
          var val = outcome.value;
          serviceResult.regions[reg] = val;
          serviceResult.totalResources += val.totalResources;
          if (val.errors && val.errors.length) {
            for (var e = 0; e < val.errors.length; e++) {
              serviceResult.errors.push(reg + ': ' + val.errors[e]);
            }
          }
        } else {
          var reason =
            outcome.reason && outcome.reason.message ? outcome.reason.message : String(outcome.reason);
          serviceResult.regions[reg] = { error: reason };
          serviceResult.errors.push(reg + ': ' + reason);
        }
      }
    }

    this.results[serviceKey] = serviceResult;
  };

  AWSScanner.prototype.getFinalResults = function () {
    var out = {};
    if (this.accountInfo) {
      out.account_info = this.accountInfo;
    }
    if (this.scanTiming) {
      out.scan_timing = this.scanTiming;
    }
    var keys = Object.keys(this.results);
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = this.results[keys[i]];
    }
    return out;
  };

  /**
   * Full scan: validate, init SDK, discover regions, parallel per-service scan.
   */
  AWSScanner.prototype.scan = async function (credentials) {
    var scanStart = Date.now();
    var scanStartIso = new Date().toISOString();
    this.results = {};
    this.scanTiming = null;

    this.validateCredentials(credentials);
    this.initSDK(credentials, 'us-east-1');
    await this.discoverRegions();

    var catalog = window.AWS_SERVICES;
    var serviceKeys = Object.keys(catalog);
    var total = serviceKeys.length;
    var self = this;
    var svcBatch = this.getScanConfig().concurrentServices;

    var runOne = async function (key) {
      var def = catalog[key];
      try {
        await self.scanService(key, def);
      } catch (err) {
        self.results[key] = {
          name: def.name,
          category: def.category,
          error: err.message || String(err),
          regions: {},
          totalResources: 0,
          errors: [String(err)]
        };
      }
    };

    var finished = 0;
    for (var off = 0; off < serviceKeys.length; off += svcBatch) {
      var chunk = serviceKeys.slice(off, off + svcBatch);
      await Promise.all(
        chunk.map(function (key) {
          var def = catalog[key];
          return runOne(key).then(function () {
            finished++;
            if (typeof self.onProgress === 'function') {
              self.onProgress({
                serviceKey: key,
                name: def.name,
                completed: finished,
                total: total
              });
            }
          });
        })
      );
    }

    var scanEnd = Date.now();
    this.scanTiming = {
      startTime: scanStart,
      endTime: scanEnd,
      startDate: scanStartIso,
      endDate: new Date().toISOString(),
      totalDuration: scanEnd - scanStart,
      formattedDuration:
        window.Utils && window.Utils.formatDuration
          ? window.Utils.formatDuration(scanEnd - scanStart)
          : String(scanEnd - scanStart) + 'ms'
    };

    return this.getFinalResults();
  };

  window.AWSScanner = AWSScanner;
})();
