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

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function AWSScanner() {
    this.regions = [];
    this.results = {};
    this.accountInfo = null;
    this.scanTiming = null;
    this.onProgress = null;
    this.scanMode = 'full';
    this.deepRegion = null;
    this.requestTimeoutMs = 5000;
    this.timeoutBaseMs = 5000;
    this.timeoutMaxMs = 45000;
    this.timeoutMultiplier = 1.5;
    this.maxApiAttempts = 3;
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
      await this.discoverRegions();
      return {
        success: true,
        accountInfo: this.accountInfo,
        regions: this.regions.slice()
      };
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
    var deep = this.scanMode === 'deep' && this.deepRegion && String(this.deepRegion).trim();
    if (deep) {
      if (def.global) {
        return ['us-east-1'];
      }
      if (def.region) {
        return [def.region];
      }
      return [String(this.deepRegion).trim()];
    }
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

  AWSScanner.prototype.initTimeoutState = function () {
    var cfg = window.AWS_TIMEOUT_CONFIG || {};
    this.timeoutBaseMs = typeof cfg.baseMs === 'number' ? cfg.baseMs : 5000;
    this.timeoutMaxMs = typeof cfg.maxMs === 'number' ? cfg.maxMs : 45000;
    this.timeoutMultiplier = typeof cfg.multiplier === 'number' ? cfg.multiplier : 1.5;
    this.maxApiAttempts = typeof cfg.maxAttemptsPerApi === 'number' ? cfg.maxAttemptsPerApi : 3;
    this.requestTimeoutMs = this.timeoutBaseMs;
  };

  AWSScanner.prototype.promiseWithTimeout = function (promise, ms) {
    var done = false;
    return new Promise(function (resolve, reject) {
      var tid = setTimeout(function () {
        if (done) {
          return;
        }
        done = true;
        var err = new Error('Request timed out');
        err.code = 'Timeout';
        err.isTimeout = true;
        reject(err);
      }, ms);
      promise.then(
        function (v) {
          if (done) {
            return;
          }
          done = true;
          clearTimeout(tid);
          resolve(v);
        },
        function (e) {
          if (done) {
            return;
          }
          done = true;
          clearTimeout(tid);
          reject(e);
        }
      );
    });
  };

  AWSScanner.prototype.isDefinitiveAwsFailure = function (err) {
    if (!err) {
      return false;
    }
    var code = err.code || '';
    var definitive = [
      'AccessDenied',
      'AccessDeniedException',
      'UnauthorizedOperation',
      'InvalidClientTokenId',
      'ExpiredToken',
      'ExpiredTokenException',
      'ValidationException',
      'ValidationError',
      'InvalidParameterValue',
      'MalformedPolicyDocument',
      'InvalidAction',
      'NotAuthorized',
      'ForbiddenException',
      'UnrecognizedClientException',
      'OptInRequired'
    ];
    if (definitive.indexOf(code) >= 0) {
      return true;
    }
    var msg = String(err.message || '');
    if (msg.indexOf('API not found on client') >= 0) {
      return true;
    }
    if (msg.indexOf('Unknown AWS SDK client') >= 0) {
      return true;
    }
    if (msg === 'Network Failure') {
      return true;
    }
    return false;
  };

  AWSScanner.prototype.isSlowOrTransientFailure = function (err) {
    if (!err) {
      return false;
    }
    if (err.isTimeout || err.code === 'Timeout') {
      return true;
    }
    var code = err.code || '';
    if (
      code === 'NetworkingError' ||
      code === 'TimeoutError' ||
      code === 'ThrottlingException' ||
      code === 'Throttling' ||
      code === 'RequestLimitExceeded' ||
      code === 'SlowDown' ||
      code === 'ServiceUnavailable' ||
      code === 'InternalServerError' ||
      code === 'PriorRequestNotComplete' ||
      code === 'TooManyRequestsException' ||
      code === 'TooManyRequests' ||
      code === 'ProvisionedThroughputExceededException'
    ) {
      return true;
    }
    var status = err.statusCode;
    if (status === 429 || status === 503) {
      return true;
    }
    var msg = String(err.message || '');
    if (/timed?\s*out/i.test(msg) || /network/i.test(msg)) {
      return true;
    }
    if (/\b429\b|too many requests|rate exceed|rate limit/i.test(msg)) {
      return true;
    }
    return false;
  };

  /** True when we should use a longer backoff before retrying. */
  AWSScanner.prototype.isThrottleLikeError = function (err) {
    if (!err) {
      return false;
    }
    var code = err.code || '';
    if (
      code === 'ThrottlingException' ||
      code === 'Throttling' ||
      code === 'RequestLimitExceeded' ||
      code === 'SlowDown' ||
      code === 'TooManyRequestsException' ||
      code === 'TooManyRequests' ||
      code === 'ProvisionedThroughputExceededException'
    ) {
      return true;
    }
    if (err.statusCode === 429) {
      return true;
    }
    var msg = String(err.message || '');
    return /\b429\b|too many requests/i.test(msg);
  };

  AWSScanner.prototype.easeTimeoutAfterSuccess = function () {
    this.requestTimeoutMs = Math.max(
      this.timeoutBaseMs,
      Math.floor(this.requestTimeoutMs * 0.88)
    );
  };

  AWSScanner.prototype.bumpTimeoutForRetry = function () {
    this.requestTimeoutMs = Math.min(
      Math.floor(this.requestTimeoutMs * this.timeoutMultiplier),
      this.timeoutMaxMs
    );
  };

  AWSScanner.prototype.invokeApiAdaptive = async function (client, api, params) {
    var method = client[api];
    if (typeof method !== 'function') {
      throw new Error('API not found on client: ' + api);
    }
    var callParams = params && typeof params === 'object' ? params : {};
    var attempt = 0;
    var lastErr = null;
    while (attempt < this.maxApiAttempts) {
      attempt++;
      try {
        var p = method.call(client, callParams).promise();
        var response = await this.promiseWithTimeout(p, this.requestTimeoutMs);
        this.easeTimeoutAfterSuccess();
        return response;
      } catch (err) {
        lastErr = err;
        if (this.isDefinitiveAwsFailure(err)) {
          this.requestTimeoutMs = this.timeoutBaseMs;
          throw err;
        }
        if (attempt < this.maxApiAttempts && this.isSlowOrTransientFailure(err)) {
          this.bumpTimeoutForRetry();
          var backoffMs = 200 * attempt;
          if (this.isThrottleLikeError(err)) {
            backoffMs = Math.min(10000, 500 * Math.pow(2, attempt - 1));
          }
          await sleep(backoffMs);
          continue;
        }
        this.requestTimeoutMs = this.timeoutBaseMs;
        throw err;
      }
    }
    throw lastErr || new Error('invokeApiAdaptive failed');
  };

  AWSScanner.prototype.emitRegionProgress = function (serviceKey, def, region, completed, total) {
    if (typeof this.onProgress !== 'function') {
      return;
    }
    this.onProgress({
      kind: 'region',
      completed: completed,
      total: total,
      region: region,
      serviceKey: serviceKey,
      name: def.name
    });
  };

  AWSScanner.prototype.isCorsBlocked = function (serviceKey) {
    var list = window.AWS_CORS_BLOCKED_SERVICES || [];
    return list.indexOf(serviceKey) >= 0;
  };

  AWSScanner.prototype.isExcludedNotInventory = function (serviceKey) {
    var arr = window.AWS_EXCLUDED_SERVICES;
    if (!arr || !arr.length) {
      return false;
    }
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === serviceKey) {
        return true;
      }
    }
    return false;
  };

  /** Keys that would have been scanned but are excluded as non-inventory (for summary). */
  AWSScanner.prototype.getExcludedNotInventoryKeys = function () {
    var catalog = window.AWS_SERVICES;
    var keys;
    if (this.scanMode === 'quick') {
      var q = window.AWS_QUICK_SCAN_KEYS || [];
      keys = q.filter(function (k) {
        return !!catalog[k];
      });
    } else {
      keys = Object.keys(catalog);
    }
    var self = this;
    return keys
      .filter(function (k) {
        return self.isExcludedNotInventory(k);
      })
      .sort();
  };

  AWSScanner.prototype.getServiceKeysForScan = function () {
    var catalog = window.AWS_SERVICES;
    var keys;
    if (this.scanMode === 'quick') {
      var q = window.AWS_QUICK_SCAN_KEYS || [];
      keys = q.filter(function (k) {
        return !!catalog[k];
      });
    } else {
      keys = Object.keys(catalog);
    }
    var self = this;
    return keys.filter(function (k) {
      return !self.isExcludedNotInventory(k);
    });
  };

  AWSScanner.prototype.getNonCorsServiceKeys = function () {
    var keys = this.getServiceKeysForScan();
    var self = this;
    return keys.filter(function (k) {
      return !self.isCorsBlocked(k);
    });
  };

  AWSScanner.prototype.getCorsBlockedServiceKeys = function () {
    var keys = this.getServiceKeysForScan();
    var self = this;
    return keys.filter(function (k) {
      return self.isCorsBlocked(k);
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
      var entry = def.apis[i];
      var apiName, apiParams;
      if (typeof entry === 'object' && entry !== null && entry.api) {
        apiName = entry.api;
        apiParams = entry.params || {};
      } else {
        apiName = entry;
        apiParams = {};
      }
      try {
        var response = await this.invokeApiAdaptive(client, apiName, apiParams);
        var resources = this.extractResources(response, apiName);
        regionResult.apis[apiName] = resources;
        regionResult.totalResources += this.countResources(resources);
      } catch (err) {
        var msg = err.message || String(err);
        regionResult.apis[apiName] = { error: msg };
        regionResult.errors.push(apiName + ': ' + msg);
      }
    }

    return regionResult;
  };

  AWSScanner.prototype.getScanConfig = function () {
    var c = window.AWS_SCAN_CONFIG || {};
    return {
      concurrentServices: typeof c.concurrentServices === 'number' ? c.concurrentServices : 6,
      concurrentRegions: typeof c.concurrentRegions === 'number' ? c.concurrentRegions : 10,
      retryFailedRegionsWhenPartialSuccess:
        c.retryFailedRegionsWhenPartialSuccess !== false
    };
  };

  /** Region scan had no thrown error and no per-API errors. */
  AWSScanner.prototype.regionScanFullySucceeded = function (val) {
    if (!val || val.error) {
      return false;
    }
    return !val.errors || val.errors.length === 0;
  };

  /** Recompute totalResources and errors[] from serviceResult.regions (after partial retries). */
  AWSScanner.prototype.rebuildServiceResultAggregates = function (serviceResult, regionKeys) {
    serviceResult.totalResources = 0;
    serviceResult.errors = [];
    for (var i = 0; i < regionKeys.length; i++) {
      var reg = regionKeys[i];
      var val = serviceResult.regions[reg];
      if (!val) {
        continue;
      }
      if (typeof val.totalResources === 'number') {
        serviceResult.totalResources += val.totalResources;
      }
      if (val.error) {
        serviceResult.errors.push(reg + ': ' + val.error);
      } else if (val.errors && val.errors.length) {
        for (var e = 0; e < val.errors.length; e++) {
          serviceResult.errors.push(reg + ': ' + val.errors[e]);
        }
      }
    }
  };

  AWSScanner.prototype.scanService = async function (serviceKey, def) {
    if (this.isCorsBlocked(serviceKey)) {
      this.results[serviceKey] = {
        name: def.name,
        category: def.category,
        regions: {},
        totalResources: 0,
        corsBlocked: true,
        errors: ['Skipped — known CORS-blocked service (' + def.name + ')']
      };
      return;
    }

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

    var regionPool = this.getScanConfig().concurrentRegions;
    var regionTotal = regions.length;
    var regionDone = 0;
    var serviceResult = {
      name: def.name,
      category: def.category,
      regions: {},
      totalResources: 0,
      errors: []
    };

    this.emitRegionProgress(serviceKey, def, null, 0, regionTotal);

    var rIdx = 0;
    var scanner = this;

    function runRegion() {
      if (rIdx >= regions.length) return Promise.resolve();
      var ri = rIdx++;
      var reg = regions[ri];
      return scanner
        .scanServiceInRegion(serviceKey, def, reg)
        .then(function (val) {
          serviceResult.regions[reg] = val;
          serviceResult.totalResources += val.totalResources;
          if (val.errors && val.errors.length) {
            for (var e = 0; e < val.errors.length; e++) {
              serviceResult.errors.push(reg + ': ' + val.errors[e]);
            }
          }
        })
        .catch(function (err) {
          var reason = err && err.message ? err.message : String(err);
          serviceResult.regions[reg] = { error: reason };
          serviceResult.errors.push(reg + ': ' + reason);
        })
        .then(function () {
          regionDone++;
          scanner.emitRegionProgress(serviceKey, def, reg, regionDone, regionTotal);
          return runRegion();
        });
    }

    var rWorkers = [];
    for (var rw = 0; rw < Math.min(regionPool, regions.length); rw++) {
      rWorkers.push(runRegion());
    }
    await Promise.all(rWorkers);

    var scanCfg = this.getScanConfig();
    if (scanCfg.retryFailedRegionsWhenPartialSuccess) {
      var anyFullSuccess = false;
      var failedRegionList = [];
      for (var si = 0; si < regions.length; si++) {
        var rk = regions[si];
        var rv = serviceResult.regions[rk];
        if (this.regionScanFullySucceeded(rv)) {
          anyFullSuccess = true;
        } else if (rv) {
          failedRegionList.push(rk);
        }
      }
      if (anyFullSuccess && failedRegionList.length > 0) {
        for (var fj = 0; fj < failedRegionList.length; fj++) {
          var fr = failedRegionList[fj];
          try {
            var retryVal = await this.scanServiceInRegion(serviceKey, def, fr);
            serviceResult.regions[fr] = retryVal;
          } catch (retryErr) {
            var retryReason =
              retryErr && retryErr.message ? retryErr.message : String(retryErr);
            serviceResult.regions[fr] = { error: retryReason };
          }
          if (fj < failedRegionList.length - 1) {
            await sleep(80);
          }
        }
        this.rebuildServiceResultAggregates(serviceResult, regions);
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
   * Scan: options.mode quick | deep | full; options.deepRegion for deep (optional, defaults from discovery).
   */
  AWSScanner.prototype.scan = async function (credentials, options) {
    options = options || {};
    var scanStart = Date.now();
    var scanStartIso = new Date().toISOString();
    this.results = {};
    this.scanTiming = null;

    this.scanMode = options.mode || 'full';
    this.deepRegion = (options.deepRegion && String(options.deepRegion).trim()) || null;

    this.validateCredentials(credentials);
    this.initSDK(credentials, 'us-east-1');
    this.initTimeoutState();
    await this.discoverRegions();

    if (this.scanMode === 'deep') {
      if (!this.deepRegion && this.regions.length) {
        this.deepRegion =
          this.regions.indexOf('us-east-1') >= 0 ? 'us-east-1' : this.regions[0];
      }
    }

    var catalog = window.AWS_SERVICES;
    var serviceKeys = this.getServiceKeysForScan();

    var total = serviceKeys.length;
    var self = this;
    var poolSize = this.getScanConfig().concurrentServices;

    var finished = 0;
    var idx = 0;

    function runNext() {
      if (idx >= serviceKeys.length) return Promise.resolve();
      var i = idx++;
      var key = serviceKeys[i];
      var def = catalog[key];
      return self.scanService(key, def).catch(function (err) {
        self.results[key] = {
          name: def.name,
          category: def.category,
          error: err.message || String(err),
          regions: {},
          totalResources: 0,
          errors: [String(err)]
        };
      }).then(function () {
        finished++;
        if (typeof self.onProgress === 'function') {
          self.onProgress({
            kind: 'service',
            serviceKey: key,
            name: def.name || key,
            completed: finished,
            total: total
          });
        }
        return runNext();
      });
    }

    var workers = [];
    for (var w = 0; w < Math.min(poolSize, serviceKeys.length); w++) {
      workers.push(runNext());
    }
    await Promise.all(workers);

    var scanEnd = Date.now();
    var corsBlockedKeys = this.getCorsBlockedServiceKeys();
    var corsN = corsBlockedKeys.length;
    var planN = serviceKeys.length;
    var excludedKeys = this.getExcludedNotInventoryKeys();
    var excludedN = excludedKeys.length;
    this.scanTiming = {
      startTime: scanStart,
      endTime: scanEnd,
      startDate: scanStartIso,
      endDate: new Date().toISOString(),
      totalDuration: scanEnd - scanStart,
      formattedDuration:
        window.Utils && window.Utils.formatDuration
          ? window.Utils.formatDuration(scanEnd - scanStart)
          : String(scanEnd - scanStart) + 'ms',
      scanMode: this.scanMode,
      deepRegion: this.deepRegion || null,
      /** All service slots included for this scan mode (quick/full/deep). */
      servicesInPlan: planN,
      /** Same as servicesInPlan; kept for older exports. */
      servicesScanned: planN,
      /** Services we actually called from the browser (plan minus CORS skips). */
      servicesApiProbed: planN - corsN,
      corsBlockedCount: corsN,
      corsBlockedServices: corsBlockedKeys,
      excludedNotInventoryCount: excludedN,
      excludedNotInventoryServices: excludedKeys
    };

    return this.getFinalResults();
  };

  window.AWSScanner = AWSScanner;
})();
