export namespace agent {
	
	export class HostReach {
	    host: string;
	    requests: string[];
	    local: boolean;
	    approved: boolean;
	
	    static createFrom(source: any = {}) {
	        return new HostReach(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.host = source["host"];
	        this.requests = source["requests"];
	        this.local = source["local"];
	        this.approved = source["approved"];
	    }
	}
	export class WrittenVariables {
	    kind: string;
	    name: string;
	    names: string[];
	
	    static createFrom(source: any = {}) {
	        return new WrittenVariables(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.names = source["names"];
	    }
	}
	export class Activity {
	    folder: boolean;
	    workspace: string;
	    changes: workspace.Change[];
	    authored: string[];
	    variables: WrittenVariables[];
	    hosts: HostReach[];
	    refused: string[];
	    reached: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new Activity(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.folder = source["folder"];
	        this.workspace = source["workspace"];
	        this.changes = this.convertValues(source["changes"], workspace.Change);
	        this.authored = source["authored"];
	        this.variables = this.convertValues(source["variables"], WrittenVariables);
	        this.hosts = this.convertValues(source["hosts"], HostReach);
	        this.refused = source["refused"];
	        this.reached = source["reached"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

export namespace ai {
	
	export class Config {
	    provider: string;
	    baseUrl: string;
	    model: string;
	    allowInsecure: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.provider = source["provider"];
	        this.baseUrl = source["baseUrl"];
	        this.model = source["model"];
	        this.allowInsecure = source["allowInsecure"];
	    }
	}
	export class Error {
	    kind: string;
	    status: number;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new Error(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.status = source["status"];
	        this.message = source["message"];
	    }
	}
	export class Prompt {
	    system: string;
	    user: string;
	    schema?: any;
	
	    static createFrom(source: any = {}) {
	        return new Prompt(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.system = source["system"];
	        this.user = source["user"];
	        this.schema = source["schema"];
	    }
	}

}

export namespace appdata {
	
	export class Backup {
	    id: string;
	    kind: string;
	    version: string;
	    createdAt: number;
	    size: number;
	
	    static createFrom(source: any = {}) {
	        return new Backup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.kind = source["kind"];
	        this.version = source["version"];
	        this.createdAt = source["createdAt"];
	        this.size = source["size"];
	    }
	}
	export class CertificateFiles {
	    host: string;
	    certFile: string;
	    keyFile: string;
	    passphrase?: string;
	    passphraseSaved?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CertificateFiles(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.host = source["host"];
	        this.certFile = source["certFile"];
	        this.keyFile = source["keyFile"];
	        this.passphrase = source["passphrase"];
	        this.passphraseSaved = source["passphraseSaved"];
	    }
	}
	export class Folder {
	    id: string;
	    name: string;
	    parentId: string;
	    sortOrder: number;
	    variables: string;
	    color?: string;
	    tags?: string[];
	    description: string;
	    grpcImportRoots?: string;
	    grpcUploadedProtos?: string;
	    grpcUploadedAt?: string;
	    headers: string;
	    auth: engine.Auth;
	    preScript: string;
	    postScript: string;
	    assertions: string;
	    scriptTimeoutMs?: number;
	    notes?: string;
	    conditions: engine.Conditions;
	    proxy: engine.Proxy;
	    collectionVariables?: string;
	    collectionVariablesMeta?: string;
	    isOpen: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Folder(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.parentId = source["parentId"];
	        this.sortOrder = source["sortOrder"];
	        this.variables = source["variables"];
	        this.color = source["color"];
	        this.tags = source["tags"];
	        this.description = source["description"];
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.grpcUploadedProtos = source["grpcUploadedProtos"];
	        this.grpcUploadedAt = source["grpcUploadedAt"];
	        this.headers = source["headers"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.preScript = source["preScript"];
	        this.postScript = source["postScript"];
	        this.assertions = source["assertions"];
	        this.scriptTimeoutMs = source["scriptTimeoutMs"];
	        this.notes = source["notes"];
	        this.conditions = this.convertValues(source["conditions"], engine.Conditions);
	        this.proxy = this.convertValues(source["proxy"], engine.Proxy);
	        this.collectionVariables = source["collectionVariables"];
	        this.collectionVariablesMeta = source["collectionVariablesMeta"];
	        this.isOpen = source["isOpen"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class HistoryCall {
	    at: string;
	    statusCode?: number;
	    noResponse?: boolean;
	    reason?: string;
	    durationMs?: number;
	    size?: number;
	    responseId?: string;
	    source?: responses.Source;
	    host?: string;
	    query?: string;
	
	    static createFrom(source: any = {}) {
	        return new HistoryCall(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.at = source["at"];
	        this.statusCode = source["statusCode"];
	        this.noResponse = source["noResponse"];
	        this.reason = source["reason"];
	        this.durationMs = source["durationMs"];
	        this.size = source["size"];
	        this.responseId = source["responseId"];
	        this.source = this.convertValues(source["source"], responses.Source);
	        this.host = source["host"];
	        this.query = source["query"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class HistoryEntry {
	    id: string;
	    name: string;
	    description: string;
	    tags?: string[];
	    url: string;
	    method: string;
	    headers: string;
	    body: string;
	    bodyType: string;
	    queryParams: string;
	    folderId: string;
	    graphqlQuery: string;
	    graphqlVariables: string;
	    auth: engine.Auth;
	    options: engine.Options;
	    extractors: string;
	    assertions: string;
	    examples: string;
	    preScript: string;
	    postScript: string;
	    grpcMethod: string;
	    grpcMessage: string;
	    grpcProtos: string;
	    grpcImportRoots?: string;
	    mcpMethod: string;
	    mcpTool: string;
	    mcpArguments: string;
	    socketProtocol: string;
	    socketMessages: string;
	    vars: string;
	    notes: string;
	    jsonDepth: string;
	    defaultView: string;
	    timestamp: string;
	    sortOrder: number;
	    linkedTo?: string;
	    statusCode?: number;
	    noResponse?: boolean;
	    calls?: HistoryCall[];
	    requestId?: string;
	
	    static createFrom(source: any = {}) {
	        return new HistoryEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.tags = source["tags"];
	        this.url = source["url"];
	        this.method = source["method"];
	        this.headers = source["headers"];
	        this.body = source["body"];
	        this.bodyType = source["bodyType"];
	        this.queryParams = source["queryParams"];
	        this.folderId = source["folderId"];
	        this.graphqlQuery = source["graphqlQuery"];
	        this.graphqlVariables = source["graphqlVariables"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.options = this.convertValues(source["options"], engine.Options);
	        this.extractors = source["extractors"];
	        this.assertions = source["assertions"];
	        this.examples = source["examples"];
	        this.preScript = source["preScript"];
	        this.postScript = source["postScript"];
	        this.grpcMethod = source["grpcMethod"];
	        this.grpcMessage = source["grpcMessage"];
	        this.grpcProtos = source["grpcProtos"];
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.mcpMethod = source["mcpMethod"];
	        this.mcpTool = source["mcpTool"];
	        this.mcpArguments = source["mcpArguments"];
	        this.socketProtocol = source["socketProtocol"];
	        this.socketMessages = source["socketMessages"];
	        this.vars = source["vars"];
	        this.notes = source["notes"];
	        this.jsonDepth = source["jsonDepth"];
	        this.defaultView = source["defaultView"];
	        this.timestamp = source["timestamp"];
	        this.sortOrder = source["sortOrder"];
	        this.linkedTo = source["linkedTo"];
	        this.statusCode = source["statusCode"];
	        this.noResponse = source["noResponse"];
	        this.calls = this.convertValues(source["calls"], HistoryCall);
	        this.requestId = source["requestId"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Settings {
	    proxyMode: string;
	    proxyUrl: string;
	    proxyBypass: string;
	    proxyAuth: string;
	    certificates: CertificateFiles[];
	    caFile: string;
	    resolve: string[];
	    ipFamily: string;
	
	    static createFrom(source: any = {}) {
	        return new Settings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.proxyMode = source["proxyMode"];
	        this.proxyUrl = source["proxyUrl"];
	        this.proxyBypass = source["proxyBypass"];
	        this.proxyAuth = source["proxyAuth"];
	        this.certificates = this.convertValues(source["certificates"], CertificateFiles);
	        this.caFile = source["caFile"];
	        this.resolve = source["resolve"];
	        this.ipFamily = source["ipFamily"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SavedData {
	    variables?: string;
	    environments: workspace.Environment[];
	    activeEnvironmentId: string;
	    requests: workspace.Request[];
	    folders: Folder[];
	    history: HistoryEntry[];
	    cookies: engine.CookieInfo[];
	    settings: Settings;
	    restricted?: boolean;
	    globals?: workspace.Environment[];
	    activeGlobalId?: string;
	    collectionVariables?: string;
	    collectionVariablesMeta?: string;
	    dotEnv?: Record<string, string>;
	    collectionSettings: workspace.Settings;
	    sharedOrder?: boolean;
	    flows?: workspace.Flow[];
	    specs?: workspace.Spec[];
	    secretGaps?: Record<string, any>;
	
	    static createFrom(source: any = {}) {
	        return new SavedData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.variables = source["variables"];
	        this.environments = this.convertValues(source["environments"], workspace.Environment);
	        this.activeEnvironmentId = source["activeEnvironmentId"];
	        this.requests = this.convertValues(source["requests"], workspace.Request);
	        this.folders = this.convertValues(source["folders"], Folder);
	        this.history = this.convertValues(source["history"], HistoryEntry);
	        this.cookies = this.convertValues(source["cookies"], engine.CookieInfo);
	        this.settings = this.convertValues(source["settings"], Settings);
	        this.restricted = source["restricted"];
	        this.globals = this.convertValues(source["globals"], workspace.Environment);
	        this.activeGlobalId = source["activeGlobalId"];
	        this.collectionVariables = source["collectionVariables"];
	        this.collectionVariablesMeta = source["collectionVariablesMeta"];
	        this.dotEnv = source["dotEnv"];
	        this.collectionSettings = this.convertValues(source["collectionSettings"], workspace.Settings);
	        this.sharedOrder = source["sharedOrder"];
	        this.flows = this.convertValues(source["flows"], workspace.Flow);
	        this.specs = this.convertValues(source["specs"], workspace.Spec);
	        this.secretGaps = source["secretGaps"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace assist {
	
	export class AiModelsReply {
	    models: string[];
	    error?: ai.Error;
	
	    static createFrom(source: any = {}) {
	        return new AiModelsReply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.models = source["models"];
	        this.error = this.convertValues(source["error"], ai.Error);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AiReply {
	    text: string;
	    error?: ai.Error;
	
	    static createFrom(source: any = {}) {
	        return new AiReply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.text = source["text"];
	        this.error = this.convertValues(source["error"], ai.Error);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace capture {
	
	export class Answer {
	    status?: number;
	    headers?: mock.Header[];
	    body?: string;
	    bodyEncoding?: string;
	    contentType?: string;
	    file?: string;
	
	    static createFrom(source: any = {}) {
	        return new Answer(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.headers = this.convertValues(source["headers"], mock.Header);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	        this.contentType = source["contentType"];
	        this.file = source["file"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class BodyEdit {
	    find?: string;
	    replace?: string;
	    regex?: boolean;
	    path?: string;
	    value?: string;
	
	    static createFrom(source: any = {}) {
	        return new BodyEdit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.find = source["find"];
	        this.replace = source["replace"];
	        this.regex = source["regex"];
	        this.path = source["path"];
	        this.value = source["value"];
	    }
	}
	export class Throttle {
	    latencyMs?: number;
	    downloadKBps?: number;
	    uploadKBps?: number;
	
	    static createFrom(source: any = {}) {
	        return new Throttle(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.latencyMs = source["latencyMs"];
	        this.downloadKBps = source["downloadKBps"];
	        this.uploadKBps = source["uploadKBps"];
	    }
	}
	export class Edit {
	    setHeaders?: mock.Header[];
	    removeHeaders?: string[];
	    body?: BodyEdit[];
	
	    static createFrom(source: any = {}) {
	        return new Edit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.setHeaders = this.convertValues(source["setHeaders"], mock.Header);
	        this.removeHeaders = source["removeHeaders"];
	        this.body = this.convertValues(source["body"], BodyEdit);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Match {
	    method?: string;
	    host?: string;
	    path?: string;
	    pathRegex?: string;
	    conditions?: mock.Condition[];
	
	    static createFrom(source: any = {}) {
	        return new Match(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.host = source["host"];
	        this.path = source["path"];
	        this.pathRegex = source["pathRegex"];
	        this.conditions = this.convertValues(source["conditions"], mock.Condition);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Rule {
	    id: string;
	    name?: string;
	    disabled?: boolean;
	    match: Match;
	    request: Edit;
	    response: Edit;
	    mapRemote?: string;
	    answer?: Answer;
	    delayMs?: number;
	    delayMaxMs?: number;
	    fault: mock.Fault;
	    throttle: Throttle;
	    break?: string;
	
	    static createFrom(source: any = {}) {
	        return new Rule(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.disabled = source["disabled"];
	        this.match = this.convertValues(source["match"], Match);
	        this.request = this.convertValues(source["request"], Edit);
	        this.response = this.convertValues(source["response"], Edit);
	        this.mapRemote = source["mapRemote"];
	        this.answer = this.convertValues(source["answer"], Answer);
	        this.delayMs = source["delayMs"];
	        this.delayMaxMs = source["delayMaxMs"];
	        this.fault = this.convertValues(source["fault"], mock.Fault);
	        this.throttle = this.convertValues(source["throttle"], Throttle);
	        this.break = source["break"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Config {
	    rules: Rule[];
	    breakSeconds?: number;
	    restricted?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.rules = this.convertValues(source["rules"], Rule);
	        this.breakSeconds = source["breakSeconds"];
	        this.restricted = source["restricted"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Decision {
	    drop: boolean;
	    method: string;
	    url: string;
	    status: number;
	    headers: engine.HeaderEntry[];
	    body: string;
	    bodyEncoding: string;
	
	    static createFrom(source: any = {}) {
	        return new Decision(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.drop = source["drop"];
	        this.method = source["method"];
	        this.url = source["url"];
	        this.status = source["status"];
	        this.headers = this.convertValues(source["headers"], engine.HeaderEntry);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Message {
	    headers: engine.HeaderEntry[];
	    body: string;
	    bodyEncoding: string;
	    contentType: string;
	    size: number;
	    truncated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Message(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.headers = this.convertValues(source["headers"], engine.HeaderEntry);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	        this.truncated = source["truncated"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Exchange {
	    id: number;
	    // Go type: time
	    time: any;
	    method: string;
	    path: string;
	    url: string;
	    request: Message;
	    status: number;
	    response: Message;
	    durationMs: number;
	    upgraded: boolean;
	    interrupted: boolean;
	    error: string;
	    rules?: string[];
	    breakpoint?: string;
	
	    static createFrom(source: any = {}) {
	        return new Exchange(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.time = this.convertValues(source["time"], null);
	        this.method = source["method"];
	        this.path = source["path"];
	        this.url = source["url"];
	        this.request = this.convertValues(source["request"], Message);
	        this.status = source["status"];
	        this.response = this.convertValues(source["response"], Message);
	        this.durationMs = source["durationMs"];
	        this.upgraded = source["upgraded"];
	        this.interrupted = source["interrupted"];
	        this.error = source["error"];
	        this.rules = source["rules"];
	        this.breakpoint = source["breakpoint"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Held {
	    id: number;
	    phase: string;
	    // Go type: time
	    time: any;
	    rule: string;
	    // Go type: time
	    expiresAt: any;
	    method: string;
	    url: string;
	    status: number;
	    headers: engine.HeaderEntry[];
	    body: string;
	    bodyEncoding: string;
	
	    static createFrom(source: any = {}) {
	        return new Held(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.phase = source["phase"];
	        this.time = this.convertValues(source["time"], null);
	        this.rule = source["rule"];
	        this.expiresAt = this.convertValues(source["expiresAt"], null);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.status = source["status"];
	        this.headers = this.convertValues(source["headers"], engine.HeaderEntry);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	export class Settings {
	    upstream: string;
	    port: number;
	    rules: Rule[];
	    breakSeconds: number;
	
	    static createFrom(source: any = {}) {
	        return new Settings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.upstream = source["upstream"];
	        this.port = source["port"];
	        this.rules = this.convertValues(source["rules"], Rule);
	        this.breakSeconds = source["breakSeconds"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace collection {
	
	export class ProcessEnvironment {
	    names: string[];
	    values: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new ProcessEnvironment(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.names = source["names"];
	        this.values = source["values"];
	    }
	}
	export class SecretRef {
	    kind: string;
	    owner: string;
	    name: string;
	
	    static createFrom(source: any = {}) {
	        return new SecretRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.owner = source["owner"];
	        this.name = source["name"];
	    }
	}
	export class WorkspaceEntry {
	    path: string;
	    name: string;
	    pinned: boolean;
	    current: boolean;
	    missing: boolean;
	
	    static createFrom(source: any = {}) {
	        return new WorkspaceEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.name = source["name"];
	        this.pinned = source["pinned"];
	        this.current = source["current"];
	        this.missing = source["missing"];
	    }
	}
	export class WorkspaceStatus {
	    path: string;
	    name: string;
	    workspaces: WorkspaceEntry[];
	    problems: workspace.Problem[];
	    notice: string;
	    unreachable: boolean;
	
	    static createFrom(source: any = {}) {
	        return new WorkspaceStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.name = source["name"];
	        this.workspaces = this.convertValues(source["workspaces"], WorkspaceEntry);
	        this.problems = this.convertValues(source["problems"], workspace.Problem);
	        this.notice = source["notice"];
	        this.unreachable = source["unreachable"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace deeplink {
	
	export class Reply {
	    file: importer.File;
	    host?: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.file = this.convertValues(source["file"], importer.File);
	        this.host = source["host"];
	        this.error = source["error"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace diff {
	
	export class Change {
	    severity: string;
	    method?: string;
	    path?: string;
	    where?: string;
	    message: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Change(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.severity = source["severity"];
	        this.method = source["method"];
	        this.path = source["path"];
	        this.where = source["where"];
	        this.message = source["message"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Query {
	    old: openapi.Source;
	    new: openapi.Source;
	
	    static createFrom(source: any = {}) {
	        return new Query(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.old = this.convertValues(source["old"], openapi.Source);
	        this.new = this.convertValues(source["new"], openapi.Source);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Report {
	    changes: Change[];
	    breaking: number;
	    nonBreaking: number;
	    informational: number;
	    truncated: boolean;
	    warnings?: string[];
	
	    static createFrom(source: any = {}) {
	        return new Report(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.changes = this.convertValues(source["changes"], Change);
	        this.breaking = source["breaking"];
	        this.nonBreaking = source["nonBreaking"];
	        this.informational = source["informational"];
	        this.truncated = source["truncated"];
	        this.warnings = source["warnings"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Reply {
	    error?: string;
	    report?: Report;
	    text?: string;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.report = this.convertValues(source["report"], Report);
	        this.text = source["text"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace engine {
	
	export class ASAPAuth {
	    algorithm: string;
	    issuer: string;
	    subject: string;
	    audience: string;
	    keyId: string;
	    privateKey: string;
	    claims: string;
	    expiry: string;
	
	    static createFrom(source: any = {}) {
	        return new ASAPAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.algorithm = source["algorithm"];
	        this.issuer = source["issuer"];
	        this.subject = source["subject"];
	        this.audience = source["audience"];
	        this.keyId = source["keyId"];
	        this.privateKey = source["privateKey"];
	        this.claims = source["claims"];
	        this.expiry = source["expiry"];
	    }
	}
	export class AWSAuth {
	    accessKey: string;
	    secretKey: string;
	    sessionToken: string;
	    region: string;
	    service: string;
	    profile: string;
	
	    static createFrom(source: any = {}) {
	        return new AWSAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.accessKey = source["accessKey"];
	        this.secretKey = source["secretKey"];
	        this.sessionToken = source["sessionToken"];
	        this.region = source["region"];
	        this.service = source["service"];
	        this.profile = source["profile"];
	    }
	}
	export class KerberosAuth {
	    username: string;
	    password: string;
	    realm: string;
	    spn: string;
	    keytab: string;
	
	    static createFrom(source: any = {}) {
	        return new KerberosAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.username = source["username"];
	        this.password = source["password"];
	        this.realm = source["realm"];
	        this.spn = source["spn"];
	        this.keytab = source["keytab"];
	    }
	}
	export class WSSecurityAuth {
	    username: string;
	    password: string;
	    passwordType: string;
	    timestamp: string;
	
	    static createFrom(source: any = {}) {
	        return new WSSecurityAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.username = source["username"];
	        this.password = source["password"];
	        this.passwordType = source["passwordType"];
	        this.timestamp = source["timestamp"];
	    }
	}
	export class HawkAuth {
	    id: string;
	    key: string;
	    algorithm: string;
	    ext: string;
	    app: string;
	    dlg: string;
	    nonce: string;
	    timestamp: string;
	    payloadHash: string;
	
	    static createFrom(source: any = {}) {
	        return new HawkAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.key = source["key"];
	        this.algorithm = source["algorithm"];
	        this.ext = source["ext"];
	        this.app = source["app"];
	        this.dlg = source["dlg"];
	        this.nonce = source["nonce"];
	        this.timestamp = source["timestamp"];
	        this.payloadHash = source["payloadHash"];
	    }
	}
	export class JWTAuth {
	    algorithm: string;
	    secret: string;
	    secretEncoding: string;
	    privateKey: string;
	    payload: string;
	    header: string;
	    in: string;
	    prefix: string;
	    queryKey: string;
	    expiry: string;
	
	    static createFrom(source: any = {}) {
	        return new JWTAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.algorithm = source["algorithm"];
	        this.secret = source["secret"];
	        this.secretEncoding = source["secretEncoding"];
	        this.privateKey = source["privateKey"];
	        this.payload = source["payload"];
	        this.header = source["header"];
	        this.in = source["in"];
	        this.prefix = source["prefix"];
	        this.queryKey = source["queryKey"];
	        this.expiry = source["expiry"];
	    }
	}
	export class EdgeGridAuth {
	    clientToken: string;
	    clientSecret: string;
	    accessToken: string;
	    nonce: string;
	    timestamp: string;
	    headersToSign: string;
	    maxBody: string;
	
	    static createFrom(source: any = {}) {
	        return new EdgeGridAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.clientToken = source["clientToken"];
	        this.clientSecret = source["clientSecret"];
	        this.accessToken = source["accessToken"];
	        this.nonce = source["nonce"];
	        this.timestamp = source["timestamp"];
	        this.headersToSign = source["headersToSign"];
	        this.maxBody = source["maxBody"];
	    }
	}
	export class OAuth1Auth {
	    consumerKey: string;
	    consumerSecret: string;
	    token: string;
	    tokenSecret: string;
	    signatureMethod: string;
	    privateKey: string;
	    realm: string;
	    callback: string;
	    verifier: string;
	    nonce: string;
	    timestamp: string;
	    in: string;
	
	    static createFrom(source: any = {}) {
	        return new OAuth1Auth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.consumerKey = source["consumerKey"];
	        this.consumerSecret = source["consumerSecret"];
	        this.token = source["token"];
	        this.tokenSecret = source["tokenSecret"];
	        this.signatureMethod = source["signatureMethod"];
	        this.privateKey = source["privateKey"];
	        this.realm = source["realm"];
	        this.callback = source["callback"];
	        this.verifier = source["verifier"];
	        this.nonce = source["nonce"];
	        this.timestamp = source["timestamp"];
	        this.in = source["in"];
	    }
	}
	export class OAuth2 {
	    grant: string;
	    authUrl: string;
	    tokenUrl: string;
	    clientId: string;
	    clientSecret: string;
	    scope: string;
	    username: string;
	    password: string;
	    callbackUrl: string;
	    credentialsIn: string;
	    pkce: boolean;
	    headerPrefix: string;
	    accessToken: string;
	    refreshToken: string;
	    expiresAt: number;
	    resource: string;
	    params: string;
	    issuer: string;
	    deviceUrl: string;
	    sendIdToken: boolean;
	    idToken: string;
	    tokenEnvironment: string;
	
	    static createFrom(source: any = {}) {
	        return new OAuth2(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.grant = source["grant"];
	        this.authUrl = source["authUrl"];
	        this.tokenUrl = source["tokenUrl"];
	        this.clientId = source["clientId"];
	        this.clientSecret = source["clientSecret"];
	        this.scope = source["scope"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.callbackUrl = source["callbackUrl"];
	        this.credentialsIn = source["credentialsIn"];
	        this.pkce = source["pkce"];
	        this.headerPrefix = source["headerPrefix"];
	        this.accessToken = source["accessToken"];
	        this.refreshToken = source["refreshToken"];
	        this.expiresAt = source["expiresAt"];
	        this.resource = source["resource"];
	        this.params = source["params"];
	        this.issuer = source["issuer"];
	        this.deviceUrl = source["deviceUrl"];
	        this.sendIdToken = source["sendIdToken"];
	        this.idToken = source["idToken"];
	        this.tokenEnvironment = source["tokenEnvironment"];
	    }
	}
	export class Auth {
	    type: string;
	    username: string;
	    password: string;
	    token: string;
	    key: string;
	    value: string;
	    in: string;
	    oauth2: OAuth2;
	    domain: string;
	    aws: AWSAuth;
	    oauth1: OAuth1Auth;
	    edgegrid: EdgeGridAuth;
	    jwt: JWTAuth;
	    asap: ASAPAuth;
	    hawk: HawkAuth;
	    wssecurity: WSSecurityAuth;
	    kerberos: KerberosAuth;
	
	    static createFrom(source: any = {}) {
	        return new Auth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.type = source["type"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.token = source["token"];
	        this.key = source["key"];
	        this.value = source["value"];
	        this.in = source["in"];
	        this.oauth2 = this.convertValues(source["oauth2"], OAuth2);
	        this.domain = source["domain"];
	        this.aws = this.convertValues(source["aws"], AWSAuth);
	        this.oauth1 = this.convertValues(source["oauth1"], OAuth1Auth);
	        this.edgegrid = this.convertValues(source["edgegrid"], EdgeGridAuth);
	        this.jwt = this.convertValues(source["jwt"], JWTAuth);
	        this.asap = this.convertValues(source["asap"], ASAPAuth);
	        this.hawk = this.convertValues(source["hawk"], HawkAuth);
	        this.wssecurity = this.convertValues(source["wssecurity"], WSSecurityAuth);
	        this.kerberos = this.convertValues(source["kerberos"], KerberosAuth);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Certificate {
	    subject: string;
	    issuer: string;
	    notBefore: string;
	    notAfter: string;
	    names?: string[];
	    serial?: string;
	    fingerprint: string;
	    keyType?: string;
	    signature?: string;
	    ca?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Certificate(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.subject = source["subject"];
	        this.issuer = source["issuer"];
	        this.notBefore = source["notBefore"];
	        this.notAfter = source["notAfter"];
	        this.names = source["names"];
	        this.serial = source["serial"];
	        this.fingerprint = source["fingerprint"];
	        this.keyType = source["keyType"];
	        this.signature = source["signature"];
	        this.ca = source["ca"];
	    }
	}
	export class Conditions {
	    preset?: string;
	    latencyMs?: number;
	    downKbps?: number;
	    upKbps?: number;
	    dropRate?: number;
	
	    static createFrom(source: any = {}) {
	        return new Conditions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.preset = source["preset"];
	        this.latencyMs = source["latencyMs"];
	        this.downKbps = source["downKbps"];
	        this.upKbps = source["upKbps"];
	        this.dropRate = source["dropRate"];
	    }
	}
	export class CookieInfo {
	    name: string;
	    value: string;
	    domain: string;
	    path: string;
	    expires: string;
	    secure: boolean;
	    httpOnly: boolean;
	    hostOnly: boolean;
	    expired: boolean;
	    sameSite?: string;
	    disabled?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CookieInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.domain = source["domain"];
	        this.path = source["path"];
	        this.expires = source["expires"];
	        this.secure = source["secure"];
	        this.httpOnly = source["httpOnly"];
	        this.hostOnly = source["hostOnly"];
	        this.expired = source["expired"];
	        this.sameSite = source["sameSite"];
	        this.disabled = source["disabled"];
	    }
	}
	export class DeviceAuthorization {
	    deviceCode: string;
	    userCode: string;
	    verificationUri: string;
	    verificationUriComplete: string;
	    expiresAt: number;
	    interval: number;
	    error: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new DeviceAuthorization(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.deviceCode = source["deviceCode"];
	        this.userCode = source["userCode"];
	        this.verificationUri = source["verificationUri"];
	        this.verificationUriComplete = source["verificationUriComplete"];
	        this.expiresAt = source["expiresAt"];
	        this.interval = source["interval"];
	        this.error = source["error"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Discovery {
	    issuer: string;
	    authUrl: string;
	    tokenUrl: string;
	    deviceUrl: string;
	    error: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Discovery(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.issuer = source["issuer"];
	        this.authUrl = source["authUrl"];
	        this.tokenUrl = source["tokenUrl"];
	        this.deviceUrl = source["deviceUrl"];
	        this.error = source["error"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Proxy {
	    mode?: string;
	    url?: string;
	    bypass?: string;
	    auth?: string;
	
	    static createFrom(source: any = {}) {
	        return new Proxy(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.mode = source["mode"];
	        this.url = source["url"];
	        this.bypass = source["bypass"];
	        this.auth = source["auth"];
	    }
	}
	export class Options {
	    timeoutMs: number;
	    noFollowRedirects: boolean;
	    insecureTLS: boolean;
	    insecureServer?: string;
	    stream: boolean;
	    streamReconnect: boolean;
	    streamMaxEvents: number;
	    streamMaxSeconds: number;
	    skipCookies: boolean;
	    discardCookies: boolean;
	    httpVersion: string;
	    rpcTransport: string;
	    conditions: Conditions;
	    proxy: Proxy;
	    socketIoPath: string;
	    socketIoAuth: string;
	
	    static createFrom(source: any = {}) {
	        return new Options(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.timeoutMs = source["timeoutMs"];
	        this.noFollowRedirects = source["noFollowRedirects"];
	        this.insecureTLS = source["insecureTLS"];
	        this.insecureServer = source["insecureServer"];
	        this.stream = source["stream"];
	        this.streamReconnect = source["streamReconnect"];
	        this.streamMaxEvents = source["streamMaxEvents"];
	        this.streamMaxSeconds = source["streamMaxSeconds"];
	        this.skipCookies = source["skipCookies"];
	        this.discardCookies = source["discardCookies"];
	        this.httpVersion = source["httpVersion"];
	        this.rpcTransport = source["rpcTransport"];
	        this.conditions = this.convertValues(source["conditions"], Conditions);
	        this.proxy = this.convertValues(source["proxy"], Proxy);
	        this.socketIoPath = source["socketIoPath"];
	        this.socketIoAuth = source["socketIoAuth"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DiscoveryQuery {
	    issuer: string;
	    variables: string;
	    options: Options;
	
	    static createFrom(source: any = {}) {
	        return new DiscoveryQuery(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.issuer = source["issuer"];
	        this.variables = source["variables"];
	        this.options = this.convertValues(source["options"], Options);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class HeaderEntry {
	    key: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new HeaderEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.value = source["value"];
	    }
	}
	export class Phases {
	    dnsMs: number;
	    connectMs: number;
	    tlsMs: number;
	    firstByteMs: number;
	    downloadMs: number;
	
	    static createFrom(source: any = {}) {
	        return new Phases(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.dnsMs = source["dnsMs"];
	        this.connectMs = source["connectMs"];
	        this.tlsMs = source["tlsMs"];
	        this.firstByteMs = source["firstByteMs"];
	        this.downloadMs = source["downloadMs"];
	    }
	}
	export class TLSInfo {
	    version: string;
	    cipher: string;
	    protocol?: string;
	    subject?: string;
	    issuer?: string;
	    notAfter?: string;
	    chain?: Certificate[];
	
	    static createFrom(source: any = {}) {
	        return new TLSInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.cipher = source["cipher"];
	        this.protocol = source["protocol"];
	        this.subject = source["subject"];
	        this.issuer = source["issuer"];
	        this.notAfter = source["notAfter"];
	        this.chain = this.convertValues(source["chain"], Certificate);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TimelineHeader {
	    key: string;
	    value: string;
	    masked?: boolean;
	    secret?: string;
	
	    static createFrom(source: any = {}) {
	        return new TimelineHeader(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.value = source["value"];
	        this.masked = source["masked"];
	        this.secret = source["secret"];
	    }
	}
	export class Hop {
	    method: string;
	    url: string;
	    status?: number;
	    proto?: string;
	    location?: string;
	    remote?: string;
	    reused: boolean;
	    requestBytes: number;
	    sent: TimelineHeader[];
	    received: TimelineHeader[];
	    cookiesSet?: string[];
	    tls?: TLSInfo;
	    startMs: number;
	    totalMs: number;
	    phases: Phases;
	    failedPhase?: string;
	
	    static createFrom(source: any = {}) {
	        return new Hop(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.status = source["status"];
	        this.proto = source["proto"];
	        this.location = source["location"];
	        this.remote = source["remote"];
	        this.reused = source["reused"];
	        this.requestBytes = source["requestBytes"];
	        this.sent = this.convertValues(source["sent"], TimelineHeader);
	        this.received = this.convertValues(source["received"], TimelineHeader);
	        this.cookiesSet = source["cookiesSet"];
	        this.tls = this.convertValues(source["tls"], TLSInfo);
	        this.startMs = source["startMs"];
	        this.totalMs = source["totalMs"];
	        this.phases = this.convertValues(source["phases"], Phases);
	        this.failedPhase = source["failedPhase"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Incomplete {
	    reason: string;
	    received: number;
	    expected?: number;
	    text: string;
	    localized: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Incomplete(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.reason = source["reason"];
	        this.received = source["received"];
	        this.expected = source["expected"];
	        this.text = source["text"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class Layer {
	    headers: string;
	    auth: Auth;
	    grpcImportRoots?: string;
	    grpcUploadedProtos?: string;
	    conditions: Conditions;
	    proxy: Proxy;
	    name?: string;
	
	    static createFrom(source: any = {}) {
	        return new Layer(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.headers = source["headers"];
	        this.auth = this.convertValues(source["auth"], Auth);
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.grpcUploadedProtos = source["grpcUploadedProtos"];
	        this.conditions = this.convertValues(source["conditions"], Conditions);
	        this.proxy = this.convertValues(source["proxy"], Proxy);
	        this.name = source["name"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Notification {
	    method: string;
	    params?: string;
	    atMs: number;
	
	    static createFrom(source: any = {}) {
	        return new Notification(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.params = source["params"];
	        this.atMs = source["atMs"];
	    }
	}
	
	
	
	
	export class PreparedProxy {
	    mode: string;
	    address?: string;
	    bypass?: string;
	    auth?: string;
	
	    static createFrom(source: any = {}) {
	        return new PreparedProxy(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.mode = source["mode"];
	        this.address = source["address"];
	        this.bypass = source["bypass"];
	        this.auth = source["auth"];
	    }
	}
	export class PreparedPart {
	    name: string;
	    value?: string;
	    file?: string;
	    contentType?: string;
	    size?: number;
	
	    static createFrom(source: any = {}) {
	        return new PreparedPart(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.file = source["file"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	    }
	}
	export class Prepared {
	    method: string;
	    url: string;
	    headers: HeaderEntry[];
	    body: string;
	    parts?: PreparedPart[];
	    file?: string;
	    httpVersion?: string;
	    negotiate?: boolean;
	    proxy?: PreparedProxy;
	    unresolved?: string[];
	
	    static createFrom(source: any = {}) {
	        return new Prepared(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.headers = this.convertValues(source["headers"], HeaderEntry);
	        this.body = source["body"];
	        this.parts = this.convertValues(source["parts"], PreparedPart);
	        this.file = source["file"];
	        this.httpVersion = source["httpVersion"];
	        this.negotiate = source["negotiate"];
	        this.proxy = this.convertValues(source["proxy"], PreparedProxy);
	        this.unresolved = source["unresolved"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	export class ProxyOrigin {
	    level: string;
	    name?: string;
	
	    static createFrom(source: any = {}) {
	        return new ProxyOrigin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.level = source["level"];
	        this.name = source["name"];
	    }
	}
	export class ProxyDecision {
	    level: string;
	    name?: string;
	    mode: string;
	    via?: string;
	    reason: string;
	    matched?: string;
	    withheld?: string;
	    ignored?: ProxyOrigin;
	    auth?: string;
	    source?: string;
	    host?: string;
	    text: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new ProxyDecision(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.level = source["level"];
	        this.name = source["name"];
	        this.mode = source["mode"];
	        this.via = source["via"];
	        this.reason = source["reason"];
	        this.matched = source["matched"];
	        this.withheld = source["withheld"];
	        this.ignored = this.convertValues(source["ignored"], ProxyOrigin);
	        this.auth = source["auth"];
	        this.source = source["source"];
	        this.host = source["host"];
	        this.text = source["text"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ProxyProbe {
	    decision?: ProxyDecision;
	    stage: string;
	    failed?: boolean;
	    reachMs?: number;
	    tunnelMs?: number;
	    status?: number;
	    text: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new ProxyProbe(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.decision = this.convertValues(source["decision"], ProxyDecision);
	        this.stage = source["stage"];
	        this.failed = source["failed"];
	        this.reachMs = source["reachMs"];
	        this.tunnelMs = source["tunnelMs"];
	        this.status = source["status"];
	        this.text = source["text"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Request {
	    method: string;
	    url: string;
	    headers: string;
	    queryParams: string;
	    body: string;
	    bodyType: string;
	    graphqlQuery: string;
	    graphqlVariables: string;
	    auth: Auth;
	    variables: string;
	    options: Options;
	    cookies: CookieInfo[];
	    inherited?: Layer[];
	
	    static createFrom(source: any = {}) {
	        return new Request(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.headers = source["headers"];
	        this.queryParams = source["queryParams"];
	        this.body = source["body"];
	        this.bodyType = source["bodyType"];
	        this.graphqlQuery = source["graphqlQuery"];
	        this.graphqlVariables = source["graphqlVariables"];
	        this.auth = this.convertValues(source["auth"], Auth);
	        this.variables = source["variables"];
	        this.options = this.convertValues(source["options"], Options);
	        this.cookies = this.convertValues(source["cookies"], CookieInfo);
	        this.inherited = this.convertValues(source["inherited"], Layer);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CurlPaste {
	    request: Request;
	    notices?: locales.Message[];
	    others: number;
	
	    static createFrom(source: any = {}) {
	        return new CurlPaste(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.request = this.convertValues(source["request"], Request);
	        this.notices = this.convertValues(source["notices"], locales.Message);
	        this.others = source["others"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Simulated {
	    preset: string;
	    latencyMs: number;
	    downKbps: number;
	    upKbps: number;
	    dropRate: number;
	    offline?: boolean;
	    addedMs: number;
	    dropped?: string;
	    seed?: number;
	
	    static createFrom(source: any = {}) {
	        return new Simulated(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.preset = source["preset"];
	        this.latencyMs = source["latencyMs"];
	        this.downKbps = source["downKbps"];
	        this.upKbps = source["upKbps"];
	        this.dropRate = source["dropRate"];
	        this.offline = source["offline"];
	        this.addedMs = source["addedMs"];
	        this.dropped = source["dropped"];
	        this.seed = source["seed"];
	    }
	}
	export class SentPart {
	    name: string;
	    value?: string;
	    fileName?: string;
	    contentType?: string;
	    size: number;
	
	    static createFrom(source: any = {}) {
	        return new SentPart(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.fileName = source["fileName"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	    }
	}
	export class SentRequest {
	    method: string;
	    url: string;
	    headers: TimelineHeader[];
	    auth?: string;
	    bodyType?: string;
	    body?: SentBody;
	    file?: string;
	    parts?: SentPart[];
	    omitted?: number;
	    environment?: string;
	
	    static createFrom(source: any = {}) {
	        return new SentRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.headers = this.convertValues(source["headers"], TimelineHeader);
	        this.auth = source["auth"];
	        this.bodyType = source["bodyType"];
	        this.body = this.convertValues(source["body"], SentBody);
	        this.file = source["file"];
	        this.parts = this.convertValues(source["parts"], SentPart);
	        this.omitted = source["omitted"];
	        this.environment = source["environment"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SentBody {
	    body: string;
	    bodyEncoding: string;
	    contentType: string;
	    size: number;
	    truncated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SentBody(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	        this.truncated = source["truncated"];
	    }
	}
	export class Timeline {
	    hops: Hop[];
	    omitted?: number;
	    totalMs: number;
	    proxied?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Timeline(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hops = this.convertValues(source["hops"], Hop);
	        this.omitted = source["omitted"];
	        this.totalMs = source["totalMs"];
	        this.proxied = source["proxied"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Response {
	    status: string;
	    statusCode: number;
	    headers: HeaderEntry[];
	    cookies: CookieInfo[];
	    body: string;
	    bodyEncoding: string;
	    charset?: string;
	    original?: string;
	    contentType: string;
	    size: number;
	    durationMs: number;
	    url: string;
	    truncated: boolean;
	    error: string;
	    protocol?: string;
	    streamEnd?: string;
	    timeline?: Timeline;
	    sent?: SentBody;
	    request?: SentRequest;
	    simulated?: Simulated;
	    proxy?: ProxyDecision;
	    incomplete?: Incomplete;
	    failed?: boolean;
	    notifications?: Notification[];
	    unresolved?: string[];
	    outputSchema?: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Response(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.statusCode = source["statusCode"];
	        this.headers = this.convertValues(source["headers"], HeaderEntry);
	        this.cookies = this.convertValues(source["cookies"], CookieInfo);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	        this.charset = source["charset"];
	        this.original = source["original"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	        this.durationMs = source["durationMs"];
	        this.url = source["url"];
	        this.truncated = source["truncated"];
	        this.error = source["error"];
	        this.protocol = source["protocol"];
	        this.streamEnd = source["streamEnd"];
	        this.timeline = this.convertValues(source["timeline"], Timeline);
	        this.sent = this.convertValues(source["sent"], SentBody);
	        this.request = this.convertValues(source["request"], SentRequest);
	        this.simulated = this.convertValues(source["simulated"], Simulated);
	        this.proxy = this.convertValues(source["proxy"], ProxyDecision);
	        this.incomplete = this.convertValues(source["incomplete"], Incomplete);
	        this.failed = source["failed"];
	        this.notifications = this.convertValues(source["notifications"], Notification);
	        this.unresolved = source["unresolved"];
	        this.outputSchema = source["outputSchema"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	
	export class SocketRoute {
	    options: Options;
	    inherited: Layer[];
	    variables: string;
	
	    static createFrom(source: any = {}) {
	        return new SocketRoute(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.options = this.convertValues(source["options"], Options);
	        this.inherited = this.convertValues(source["inherited"], Layer);
	        this.variables = source["variables"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	export class Token {
	    accessToken: string;
	    refreshToken: string;
	    idToken: string;
	    expiresAt: number;
	    error: string;
	    pending?: boolean;
	    slowDown?: boolean;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Token(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.accessToken = source["accessToken"];
	        this.refreshToken = source["refreshToken"];
	        this.idToken = source["idToken"];
	        this.expiresAt = source["expiresAt"];
	        this.error = source["error"];
	        this.pending = source["pending"];
	        this.slowDown = source["slowDown"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TokenExchange {
	    config: OAuth2;
	    variables: string;
	    options: Options;
	    inherited?: Layer[];
	    code: string;
	    codeVerifier: string;
	    redirectUri: string;
	    refresh: boolean;
	    deviceCode: string;
	
	    static createFrom(source: any = {}) {
	        return new TokenExchange(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.config = this.convertValues(source["config"], OAuth2);
	        this.variables = source["variables"];
	        this.options = this.convertValues(source["options"], Options);
	        this.inherited = this.convertValues(source["inherited"], Layer);
	        this.code = source["code"];
	        this.codeVerifier = source["codeVerifier"];
	        this.redirectUri = source["redirectUri"];
	        this.refresh = source["refresh"];
	        this.deviceCode = source["deviceCode"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace git {
	
	export class CommentsLoaded {
	    supported: boolean;
	    ignored: boolean;
	    textLimit: number;
	    threads: workspace.CommentThread[];
	    problems: workspace.Problem[];
	    truncated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CommentsLoaded(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.supported = source["supported"];
	        this.ignored = source["ignored"];
	        this.textLimit = source["textLimit"];
	        this.threads = this.convertValues(source["threads"], workspace.CommentThread);
	        this.problems = this.convertValues(source["problems"], workspace.Problem);
	        this.truncated = source["truncated"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class GitState {
	    installed: boolean;
	    installHint: string;
	    hasFolder: boolean;
	    isRepo: boolean;
	    problem: string;
	    restricted: boolean;
	    root: string;
	    scope: string;
	    branch: string;
	    detached: boolean;
	    upstream: string;
	    ahead: number;
	    behind: number;
	    merging: boolean;
	    hasCommits: boolean;
	    changes: gitutil.Change[];
	    remotes: gitutil.Remote[];
	    githubCli: boolean;
	
	    static createFrom(source: any = {}) {
	        return new GitState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.installed = source["installed"];
	        this.installHint = source["installHint"];
	        this.hasFolder = source["hasFolder"];
	        this.isRepo = source["isRepo"];
	        this.problem = source["problem"];
	        this.restricted = source["restricted"];
	        this.root = source["root"];
	        this.scope = source["scope"];
	        this.branch = source["branch"];
	        this.detached = source["detached"];
	        this.upstream = source["upstream"];
	        this.ahead = source["ahead"];
	        this.behind = source["behind"];
	        this.merging = source["merging"];
	        this.hasCommits = source["hasCommits"];
	        this.changes = this.convertValues(source["changes"], gitutil.Change);
	        this.remotes = this.convertValues(source["remotes"], gitutil.Remote);
	        this.githubCli = source["githubCli"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace gitutil {
	
	export class Branch {
	    name: string;
	    current: boolean;
	    remote: boolean;
	    upstream: string;
	    short: string;
	    subject: string;
	
	    static createFrom(source: any = {}) {
	        return new Branch(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.current = source["current"];
	        this.remote = source["remote"];
	        this.upstream = source["upstream"];
	        this.short = source["short"];
	        this.subject = source["subject"];
	    }
	}
	export class FieldNote {
	    key: string;
	    before?: string;
	    after?: string;
	    added?: string[];
	    removed?: string[];
	    changed?: string[];
	
	    static createFrom(source: any = {}) {
	        return new FieldNote(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.before = source["before"];
	        this.after = source["after"];
	        this.added = source["added"];
	        this.removed = source["removed"];
	        this.changed = source["changed"];
	    }
	}
	export class Review {
	    kind: string;
	    name: string;
	    status: string;
	    active: boolean;
	    event?: string;
	    fields: FieldNote[];
	
	    static createFrom(source: any = {}) {
	        return new Review(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.status = source["status"];
	        this.active = source["active"];
	        this.event = source["event"];
	        this.fields = this.convertValues(source["fields"], FieldNote);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Change {
	    path: string;
	    origPath: string;
	    index: string;
	    worktree: string;
	    conflict: boolean;
	    untracked: boolean;
	    kind: string;
	    review?: Review;
	
	    static createFrom(source: any = {}) {
	        return new Change(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.origPath = source["origPath"];
	        this.index = source["index"];
	        this.worktree = source["worktree"];
	        this.conflict = source["conflict"];
	        this.untracked = source["untracked"];
	        this.kind = source["kind"];
	        this.review = this.convertValues(source["review"], Review);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class BranchChanges {
	    base: string;
	    changes: Change[];
	    more: number;
	
	    static createFrom(source: any = {}) {
	        return new BranchChanges(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.base = source["base"];
	        this.changes = this.convertValues(source["changes"], Change);
	        this.more = source["more"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Commit {
	    hash: string;
	    short: string;
	    author: string;
	    date: string;
	    subject: string;
	    parents: string[];
	    refs: string[];
	
	    static createFrom(source: any = {}) {
	        return new Commit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hash = source["hash"];
	        this.short = source["short"];
	        this.author = source["author"];
	        this.date = source["date"];
	        this.subject = source["subject"];
	        this.parents = source["parents"];
	        this.refs = source["refs"];
	    }
	}
	export class Compare {
	    before: string;
	    after: string;
	
	    static createFrom(source: any = {}) {
	        return new Compare(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.before = source["before"];
	        this.after = source["after"];
	    }
	}
	export class Conflict {
	    path: string;
	    ours: string;
	    theirs: string;
	    base: string;
	    working: string;
	    oursGone: boolean;
	    theirsGone: boolean;
	    compare?: Compare;
	
	    static createFrom(source: any = {}) {
	        return new Conflict(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.ours = source["ours"];
	        this.theirs = source["theirs"];
	        this.base = source["base"];
	        this.working = source["working"];
	        this.oursGone = source["oursGone"];
	        this.theirsGone = source["theirsGone"];
	        this.compare = this.convertValues(source["compare"], Compare);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Diff {
	    text: string;
	    binary: boolean;
	    before: string;
	    after: string;
	    review?: Review;
	    large: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Diff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.text = source["text"];
	        this.binary = source["binary"];
	        this.before = source["before"];
	        this.after = source["after"];
	        this.review = this.convertValues(source["review"], Review);
	        this.large = source["large"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Identity {
	    name: string;
	    email: string;
	
	    static createFrom(source: any = {}) {
	        return new Identity(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.email = source["email"];
	    }
	}
	export class LastChange {
	    found: boolean;
	    uncommitted: boolean;
	    path: string;
	    hash: string;
	    short: string;
	    author: string;
	    email: string;
	    date: string;
	    subject: string;
	
	    static createFrom(source: any = {}) {
	        return new LastChange(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.uncommitted = source["uncommitted"];
	        this.path = source["path"];
	        this.hash = source["hash"];
	        this.short = source["short"];
	        this.author = source["author"];
	        this.email = source["email"];
	        this.date = source["date"];
	        this.subject = source["subject"];
	    }
	}
	export class Remote {
	    name: string;
	    url: string;
	
	    static createFrom(source: any = {}) {
	        return new Remote(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.url = source["url"];
	    }
	}
	
	export class Stash {
	    index: number;
	    message: string;
	    date: string;
	
	    static createFrom(source: any = {}) {
	        return new Stash(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.index = source["index"];
	        this.message = source["message"];
	        this.date = source["date"];
	    }
	}
	export class Version {
	    content: string;
	    diff: string;
	    before: string;
	    review?: Review;
	
	    static createFrom(source: any = {}) {
	        return new Version(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.content = source["content"];
	        this.diff = source["diff"];
	        this.before = source["before"];
	        this.review = this.convertValues(source["review"], Review);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace importer {
	
	export class File {
	    name: string;
	    text: string;
	    fromLink?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new File(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.text = source["text"];
	        this.fromLink = source["fromLink"];
	    }
	}
	export class Options {
	    skipStatic: boolean;
	    includeSecrets: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Options(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.skipStatic = source["skipStatic"];
	        this.includeSecrets = source["includeSecrets"];
	    }
	}
	export class Query {
	    action: string;
	    format: string;
	    files: File[];
	    options: Options;
	    collection?: workspace.Collection;
	
	    static createFrom(source: any = {}) {
	        return new Query(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.action = source["action"];
	        this.format = source["format"];
	        this.files = this.convertValues(source["files"], File);
	        this.options = this.convertValues(source["options"], Options);
	        this.collection = this.convertValues(source["collection"], workspace.Collection);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Remark {
	    kind?: string;
	    text: string;
	    warning?: boolean;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Remark(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.text = source["text"];
	        this.warning = source["warning"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Source {
	    name: string;
	    format: string;
	    collections: number;
	    requests: number;
	    folders: number;
	    environments: number;
	    globals: number;
	
	    static createFrom(source: any = {}) {
	        return new Source(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.format = source["format"];
	        this.collections = source["collections"];
	        this.requests = source["requests"];
	        this.folders = source["folders"];
	        this.environments = source["environments"];
	        this.globals = source["globals"];
	    }
	}
	export class Reply {
	    error?: string;
	    sources: Source[];
	    requests: workspace.Request[];
	    folders: workspace.Folder[];
	    environments: workspace.Environment[];
	    globals?: workspace.Environment[];
	    variables: Record<string, string>;
	    variablesMeta?: string;
	    settings?: workspace.Settings;
	    warnings: string[];
	    notes?: string[];
	    remarks?: Remark[];
	    skipped: string[];
	    skippedLocalized?: locales.Message[];
	    sharedOrder: boolean;
	    flows?: workspace.Flow[];
	    files?: File[];
	    archive?: string;
	    collection?: workspace.Collection;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.sources = this.convertValues(source["sources"], Source);
	        this.requests = this.convertValues(source["requests"], workspace.Request);
	        this.folders = this.convertValues(source["folders"], workspace.Folder);
	        this.environments = this.convertValues(source["environments"], workspace.Environment);
	        this.globals = this.convertValues(source["globals"], workspace.Environment);
	        this.variables = source["variables"];
	        this.variablesMeta = source["variablesMeta"];
	        this.settings = this.convertValues(source["settings"], workspace.Settings);
	        this.warnings = source["warnings"];
	        this.notes = source["notes"];
	        this.remarks = this.convertValues(source["remarks"], Remark);
	        this.skipped = source["skipped"];
	        this.skippedLocalized = this.convertValues(source["skippedLocalized"], locales.Message);
	        this.sharedOrder = source["sharedOrder"];
	        this.flows = this.convertValues(source["flows"], workspace.Flow);
	        this.files = this.convertValues(source["files"], File);
	        this.archive = source["archive"];
	        this.collection = this.convertValues(source["collection"], workspace.Collection);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace links {
	
	export class OpenLink {
	    url: string;
	    host: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new OpenLink(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.host = source["host"];
	        this.error = source["error"];
	    }
	}
	export class OpenPath {
	    kind: string;
	    name?: string;
	    root?: string;
	    file?: string;
	    import?: importer.File;
	    reason?: string;
	    detail?: string;
	    count?: number;
	
	    static createFrom(source: any = {}) {
	        return new OpenPath(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.root = source["root"];
	        this.file = source["file"];
	        this.import = this.convertValues(source["import"], importer.File);
	        this.reason = source["reason"];
	        this.detail = source["detail"];
	        this.count = source["count"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace lint {
	
	export class Counts {
	    error: number;
	    warning: number;
	    info: number;
	
	    static createFrom(source: any = {}) {
	        return new Counts(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.warning = source["warning"];
	        this.info = source["info"];
	    }
	}
	export class Finding {
	    rule: string;
	    severity: string;
	    message: string;
	    path: string;
	    operation?: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Finding(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.rule = source["rule"];
	        this.severity = source["severity"];
	        this.message = source["message"];
	        this.path = source["path"];
	        this.operation = source["operation"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Query {
	    source: openapi.Source;
	    config: string;
	
	    static createFrom(source: any = {}) {
	        return new Query(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.source = this.convertValues(source["source"], openapi.Source);
	        this.config = source["config"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Report {
	    findings: Finding[];
	    counts: Counts;
	
	    static createFrom(source: any = {}) {
	        return new Report(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.findings = this.convertValues(source["findings"], Finding);
	        this.counts = this.convertValues(source["counts"], Counts);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Reply {
	    error?: string;
	    report?: Report;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.report = this.convertValues(source["report"], Report);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace live {
	
	export class WSOpened {
	    connectionId: string;
	    proxy?: engine.ProxyDecision;
	
	    static createFrom(source: any = {}) {
	        return new WSOpened(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.connectionId = source["connectionId"];
	        this.proxy = this.convertValues(source["proxy"], engine.ProxyDecision);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace loadtest {
	
	export class Bin {
	    fromMs: number;
	    toMs: number;
	    count: number;
	
	    static createFrom(source: any = {}) {
	        return new Bin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.fromMs = source["fromMs"];
	        this.toMs = source["toMs"];
	        this.count = source["count"];
	    }
	}
	export class Check {
	    expression: string;
	    metric: string;
	    observed: number;
	    limit: number;
	    unit: string;
	    passed: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Check(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.expression = source["expression"];
	        this.metric = source["metric"];
	        this.observed = source["observed"];
	        this.limit = source["limit"];
	        this.unit = source["unit"];
	        this.passed = source["passed"];
	    }
	}
	export class Config {
	    concurrency: number;
	    durationMs: number;
	    requests: number;
	    ratePerSecond: number;
	    rampMs: number;
	    failureStatus: number;
	    stages?: string;
	    thresholds?: string[];
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.concurrency = source["concurrency"];
	        this.durationMs = source["durationMs"];
	        this.requests = source["requests"];
	        this.ratePerSecond = source["ratePerSecond"];
	        this.rampMs = source["rampMs"];
	        this.failureStatus = source["failureStatus"];
	        this.stages = source["stages"];
	        this.thresholds = source["thresholds"];
	    }
	}
	export class Latency {
	    minMs: number;
	    meanMs: number;
	    p50Ms: number;
	    p90Ms: number;
	    p95Ms: number;
	    p99Ms: number;
	    maxMs: number;
	
	    static createFrom(source: any = {}) {
	        return new Latency(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.minMs = source["minMs"];
	        this.meanMs = source["meanMs"];
	        this.p50Ms = source["p50Ms"];
	        this.p90Ms = source["p90Ms"];
	        this.p95Ms = source["p95Ms"];
	        this.p99Ms = source["p99Ms"];
	        this.maxMs = source["maxMs"];
	    }
	}
	export class Report {
	    config: Config;
	    total: number;
	    succeeded: number;
	    failed: number;
	    networkErrors: number;
	    statusFailures: number;
	    statusCodes: Record<number, number>;
	    durationMs: number;
	    requestsPerSecond: number;
	    latency: Latency;
	    bytesReceived: number;
	    lateStarts?: number;
	    mostLateMs?: number;
	    errorSamples: string[];
	    distribution: Bin[];
	    stopped: boolean;
	    checks?: Check[];
	
	    static createFrom(source: any = {}) {
	        return new Report(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.config = this.convertValues(source["config"], Config);
	        this.total = source["total"];
	        this.succeeded = source["succeeded"];
	        this.failed = source["failed"];
	        this.networkErrors = source["networkErrors"];
	        this.statusFailures = source["statusFailures"];
	        this.statusCodes = source["statusCodes"];
	        this.durationMs = source["durationMs"];
	        this.requestsPerSecond = source["requestsPerSecond"];
	        this.latency = this.convertValues(source["latency"], Latency);
	        this.bytesReceived = source["bytesReceived"];
	        this.lateStarts = source["lateStarts"];
	        this.mostLateMs = source["mostLateMs"];
	        this.errorSamples = source["errorSamples"];
	        this.distribution = this.convertValues(source["distribution"], Bin);
	        this.stopped = source["stopped"];
	        this.checks = this.convertValues(source["checks"], Check);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace locales {
	
	export class Message {
	    code: string;
	    params?: Record<string, any>;
	    detail?: string;
	
	    static createFrom(source: any = {}) {
	        return new Message(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.code = source["code"];
	        this.params = source["params"];
	        this.detail = source["detail"];
	    }
	}

}

export namespace mcp {
	
	export class Implementation {
	    name: string;
	    version: string;
	
	    static createFrom(source: any = {}) {
	        return new Implementation(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.version = source["version"];
	    }
	}

}

export namespace mcpclient {
	
	export class AuthAttempt {
	    url: string;
	    status?: number;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new AuthAttempt(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.status = source["status"];
	        this.error = source["error"];
	    }
	}
	export class AuthStep {
	    step: string;
	    outcome: string;
	    problem?: string;
	    detail?: string;
	    attempts?: AuthAttempt[];
	
	    static createFrom(source: any = {}) {
	        return new AuthStep(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.step = source["step"];
	        this.outcome = source["outcome"];
	        this.problem = source["problem"];
	        this.detail = source["detail"];
	        this.attempts = this.convertValues(source["attempts"], AuthAttempt);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AuthPlan {
	    steps: AuthStep[];
	    ready: boolean;
	    config: engine.OAuth2;
	    issuerRequired: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AuthPlan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.steps = this.convertValues(source["steps"], AuthStep);
	        this.ready = source["ready"];
	        this.config = this.convertValues(source["config"], engine.OAuth2);
	        this.issuerRequired = source["issuerRequired"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Target {
	    url: string;
	    headers: string;
	    inherited?: engine.Layer[];
	    auth: engine.Auth;
	    variables: string;
	    options: engine.Options;
	
	    static createFrom(source: any = {}) {
	        return new Target(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.headers = source["headers"];
	        this.inherited = this.convertValues(source["inherited"], engine.Layer);
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.variables = source["variables"];
	        this.options = this.convertValues(source["options"], engine.Options);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AuthQuery {
	    target: Target;
	    redirectUri: string;
	    clientMetadataUrl: string;
	    native: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AuthQuery(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.target = this.convertValues(source["target"], Target);
	        this.redirectUri = source["redirectUri"];
	        this.clientMetadataUrl = source["clientMetadataUrl"];
	        this.native = source["native"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Call {
	    target: Target;
	    method: string;
	    tool: string;
	    arguments: string;
	
	    static createFrom(source: any = {}) {
	        return new Call(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.target = this.convertValues(source["target"], Target);
	        this.method = source["method"];
	        this.tool = source["tool"];
	        this.arguments = source["arguments"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Rejection {
	    name: string;
	    reason: string;
	
	    static createFrom(source: any = {}) {
	        return new Rejection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.reason = source["reason"];
	    }
	}
	export class Problem {
	    method: string;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new Problem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.message = source["message"];
	    }
	}
	export class PromptArgument {
	    name: string;
	    description: string;
	    required: boolean;
	
	    static createFrom(source: any = {}) {
	        return new PromptArgument(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.description = source["description"];
	        this.required = source["required"];
	    }
	}
	export class Prompt {
	    name: string;
	    title: string;
	    description: string;
	    arguments: PromptArgument[];
	    skeleton: string;
	
	    static createFrom(source: any = {}) {
	        return new Prompt(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.arguments = this.convertValues(source["arguments"], PromptArgument);
	        this.skeleton = source["skeleton"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ResourceTemplate {
	    uriTemplate: string;
	    name: string;
	    title: string;
	    description: string;
	    mimeType: string;
	
	    static createFrom(source: any = {}) {
	        return new ResourceTemplate(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.uriTemplate = source["uriTemplate"];
	        this.name = source["name"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.mimeType = source["mimeType"];
	    }
	}
	export class Resource {
	    uri: string;
	    name: string;
	    title: string;
	    description: string;
	    mimeType: string;
	
	    static createFrom(source: any = {}) {
	        return new Resource(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.uri = source["uri"];
	        this.name = source["name"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.mimeType = source["mimeType"];
	    }
	}
	export class Tool {
	    name: string;
	    title: string;
	    description: string;
	    inputSchema: string;
	    outputSchema: string;
	    skeleton: string;
	    fingerprint: string;
	
	    static createFrom(source: any = {}) {
	        return new Tool(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.inputSchema = source["inputSchema"];
	        this.outputSchema = source["outputSchema"];
	        this.skeleton = source["skeleton"];
	        this.fingerprint = source["fingerprint"];
	    }
	}
	export class Catalog {
	    server: mcp.Implementation;
	    protocolVersion: string;
	    legacy: boolean;
	    instructions: string;
	    serverKey: string;
	    tools: Tool[];
	    resources: Resource[];
	    resourceTemplates: ResourceTemplate[];
	    prompts: Prompt[];
	    problems: Problem[];
	    rejected: Rejection[];
	
	    static createFrom(source: any = {}) {
	        return new Catalog(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.server = this.convertValues(source["server"], mcp.Implementation);
	        this.protocolVersion = source["protocolVersion"];
	        this.legacy = source["legacy"];
	        this.instructions = source["instructions"];
	        this.serverKey = source["serverKey"];
	        this.tools = this.convertValues(source["tools"], Tool);
	        this.resources = this.convertValues(source["resources"], Resource);
	        this.resourceTemplates = this.convertValues(source["resourceTemplates"], ResourceTemplate);
	        this.prompts = this.convertValues(source["prompts"], Prompt);
	        this.problems = this.convertValues(source["problems"], Problem);
	        this.rejected = this.convertValues(source["rejected"], Rejection);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	
	
	
	

}

export namespace mock {
	
	export class Fault {
	    percent: number;
	    kind: string;
	    status: number;
	
	    static createFrom(source: any = {}) {
	        return new Fault(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.percent = source["percent"];
	        this.kind = source["kind"];
	        this.status = source["status"];
	    }
	}
	export class Behavior {
	    delayMs: number;
	    delayMaxMs: number;
	    slowBodyMs: number;
	    fault: Fault;
	
	    static createFrom(source: any = {}) {
	        return new Behavior(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.delayMs = source["delayMs"];
	        this.delayMaxMs = source["delayMaxMs"];
	        this.slowBodyMs = source["slowBodyMs"];
	        this.fault = this.convertValues(source["fault"], Fault);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Condition {
	    field: string;
	    name: string;
	    op: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new Condition(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.field = source["field"];
	        this.name = source["name"];
	        this.op = source["op"];
	        this.value = source["value"];
	    }
	}
	export class RouteOptions {
	    disabled: boolean;
	    behavior: Behavior;
	
	    static createFrom(source: any = {}) {
	        return new RouteOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.disabled = source["disabled"];
	        this.behavior = this.convertValues(source["behavior"], Behavior);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DataLookup {
	    file: string;
	    field: string;
	    name: string;
	    column: string;
	
	    static createFrom(source: any = {}) {
	        return new DataLookup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.file = source["file"];
	        this.field = source["field"];
	        this.name = source["name"];
	        this.column = source["column"];
	    }
	}
	export class Header {
	    key: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new Header(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.value = source["value"];
	    }
	}
	export class Rule {
	    id: string;
	    name: string;
	    disabled: boolean;
	    method: string;
	    path: string;
	    conditions: Condition[];
	    nth: number;
	    exampleId: string;
	    status: number;
	    headers: Header[];
	    body: string;
	    behavior: Behavior;
	    data?: DataLookup;
	
	    static createFrom(source: any = {}) {
	        return new Rule(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.disabled = source["disabled"];
	        this.method = source["method"];
	        this.path = source["path"];
	        this.conditions = this.convertValues(source["conditions"], Condition);
	        this.nth = source["nth"];
	        this.exampleId = source["exampleId"];
	        this.status = source["status"];
	        this.headers = this.convertValues(source["headers"], Header);
	        this.body = source["body"];
	        this.behavior = this.convertValues(source["behavior"], Behavior);
	        this.data = this.convertValues(source["data"], DataLookup);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Source {
	    id: string;
	    name: string;
	    method: string;
	    url: string;
	    examples: string;
	    exampleId: string;
	    path: string;
	    types: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new Source(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.method = source["method"];
	        this.url = source["url"];
	        this.examples = source["examples"];
	        this.exampleId = source["exampleId"];
	        this.path = source["path"];
	        this.types = source["types"];
	    }
	}
	export class Spec {
	    title: string;
	    sources: Source[];
	
	    static createFrom(source: any = {}) {
	        return new Spec(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.sources = this.convertValues(source["sources"], Source);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Settings {
	    port: number;
	    cors: boolean;
	    corsOrigins: string[];
	    behavior: Behavior;
	
	    static createFrom(source: any = {}) {
	        return new Settings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.port = source["port"];
	        this.cors = source["cors"];
	        this.corsOrigins = source["corsOrigins"];
	        this.behavior = this.convertValues(source["behavior"], Behavior);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Config {
	    settings: Settings;
	    spec: Spec;
	    rules: Rule[];
	    routes: Record<string, RouteOptions>;
	    selections: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.settings = this.convertValues(source["settings"], Settings);
	        this.spec = this.convertValues(source["spec"], Spec);
	        this.rules = this.convertValues(source["rules"], Rule);
	        this.routes = this.convertValues(source["routes"], RouteOptions, true);
	        this.selections = source["selections"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Entry {
	    id: number;
	    // Go type: time
	    time: any;
	    method: string;
	    path: string;
	    headers: Header[];
	    body: string;
	    bodyBytes: number;
	    route: string;
	    rule: string;
	    fault: string;
	    noExample?: boolean;
	    status: number;
	    durationMs: number;
	
	    static createFrom(source: any = {}) {
	        return new Entry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.time = this.convertValues(source["time"], null);
	        this.method = source["method"];
	        this.path = source["path"];
	        this.headers = this.convertValues(source["headers"], Header);
	        this.body = source["body"];
	        this.bodyBytes = source["bodyBytes"];
	        this.route = source["route"];
	        this.rule = source["rule"];
	        this.fault = source["fault"];
	        this.noExample = source["noExample"];
	        this.status = source["status"];
	        this.durationMs = source["durationMs"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class Route {
	    requestId: string;
	    name: string;
	    method: string;
	    path: string;
	    state: string;
	    reason?: string;
	    exampleId?: string;
	    exampleName?: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Route(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.requestId = source["requestId"];
	        this.name = source["name"];
	        this.method = source["method"];
	        this.path = source["path"];
	        this.state = source["state"];
	        this.reason = source["reason"];
	        this.exampleId = source["exampleId"];
	        this.exampleName = source["exampleName"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	

}

export namespace monitor {
	
	export class FailedCheck {
	    name: string;
	    message?: string;
	
	    static createFrom(source: any = {}) {
	        return new FailedCheck(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.message = source["message"];
	    }
	}
	export class Entry {
	    id?: string;
	    iteration?: number;
	    name: string;
	    method?: string;
	    status?: string;
	    statusCode?: number;
	    durationMs: number;
	    skipped?: boolean;
	    failed?: boolean;
	    handled?: boolean;
	    error?: string;
	    checks?: number;
	    failedChecks?: FailedCheck[];
	
	    static createFrom(source: any = {}) {
	        return new Entry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.iteration = source["iteration"];
	        this.name = source["name"];
	        this.method = source["method"];
	        this.status = source["status"];
	        this.statusCode = source["statusCode"];
	        this.durationMs = source["durationMs"];
	        this.skipped = source["skipped"];
	        this.failed = source["failed"];
	        this.handled = source["handled"];
	        this.error = source["error"];
	        this.checks = source["checks"];
	        this.failedChecks = this.convertValues(source["failedChecks"], FailedCheck);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Failure {
	    request: string;
	    error?: string;
	    checks?: string[];
	
	    static createFrom(source: any = {}) {
	        return new Failure(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.request = source["request"];
	        this.error = source["error"];
	        this.checks = source["checks"];
	    }
	}
	export class Notice {
	    event: string;
	    target: string;
	    kind: string;
	    environment?: string;
	    startedAt: string;
	    durationMs: number;
	    passed: boolean;
	    error?: string;
	    requests: number;
	    failedRequests: number;
	    failedChecks: number;
	    failures?: Failure[];
	
	    static createFrom(source: any = {}) {
	        return new Notice(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.event = source["event"];
	        this.target = source["target"];
	        this.kind = source["kind"];
	        this.environment = source["environment"];
	        this.startedAt = source["startedAt"];
	        this.durationMs = source["durationMs"];
	        this.passed = source["passed"];
	        this.error = source["error"];
	        this.requests = source["requests"];
	        this.failedRequests = source["failedRequests"];
	        this.failedChecks = source["failedChecks"];
	        this.failures = this.convertValues(source["failures"], Failure);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Record {
	    version: number;
	    id: string;
	    monitor?: string;
	    // Go type: time
	    startedAt: any;
	    kind: string;
	    target: string;
	    environment?: string;
	    durationMs: number;
	    passed: boolean;
	    exitCode: number;
	    outcome?: string;
	    error?: string;
	    summary: runner.Summary;
	    requests: Entry[];
	
	    static createFrom(source: any = {}) {
	        return new Record(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.id = source["id"];
	        this.monitor = source["monitor"];
	        this.startedAt = this.convertValues(source["startedAt"], null);
	        this.kind = source["kind"];
	        this.target = source["target"];
	        this.environment = source["environment"];
	        this.durationMs = source["durationMs"];
	        this.passed = source["passed"];
	        this.exitCode = source["exitCode"];
	        this.outcome = source["outcome"];
	        this.error = source["error"];
	        this.summary = this.convertValues(source["summary"], runner.Summary);
	        this.requests = this.convertValues(source["requests"], Entry);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace network {
	
	export class CollectionNetwork {
	    proxy: string;
	    noProxy: string;
	    ca: string;
	    resolve: string[];
	    ipVersion: string;
	    certificates: appdata.CertificateFiles[];
	    active: boolean;
	    restricted: boolean;
	    error: string;
	    globalError: string;
	
	    static createFrom(source: any = {}) {
	        return new CollectionNetwork(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.proxy = source["proxy"];
	        this.noProxy = source["noProxy"];
	        this.ca = source["ca"];
	        this.resolve = source["resolve"];
	        this.ipVersion = source["ipVersion"];
	        this.certificates = this.convertValues(source["certificates"], appdata.CertificateFiles);
	        this.active = source["active"];
	        this.restricted = source["restricted"];
	        this.error = source["error"];
	        this.globalError = source["globalError"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace openapi {
	
	export class SchemaNode {
	    name?: string;
	    ref?: string;
	    type?: string;
	    format?: string;
	    title?: string;
	    description?: string;
	    required?: boolean;
	    nullable?: boolean;
	    readOnly?: boolean;
	    writeOnly?: boolean;
	    deprecated?: boolean;
	    enum?: string[];
	    default?: string;
	    example?: string;
	    constraints?: string;
	    properties?: SchemaNode[];
	    items?: SchemaNode;
	    additionalProperties?: SchemaNode;
	    combine?: string;
	    options?: SchemaNode[];
	    circular?: boolean;
	    truncated?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SchemaNode(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.ref = source["ref"];
	        this.type = source["type"];
	        this.format = source["format"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.required = source["required"];
	        this.nullable = source["nullable"];
	        this.readOnly = source["readOnly"];
	        this.writeOnly = source["writeOnly"];
	        this.deprecated = source["deprecated"];
	        this.enum = source["enum"];
	        this.default = source["default"];
	        this.example = source["example"];
	        this.constraints = source["constraints"];
	        this.properties = this.convertValues(source["properties"], SchemaNode);
	        this.items = this.convertValues(source["items"], SchemaNode);
	        this.additionalProperties = this.convertValues(source["additionalProperties"], SchemaNode);
	        this.combine = source["combine"];
	        this.options = this.convertValues(source["options"], SchemaNode);
	        this.circular = source["circular"];
	        this.truncated = source["truncated"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class BodyInfo {
	    contentType: string;
	    schema?: SchemaNode;
	    example: string;
	
	    static createFrom(source: any = {}) {
	        return new BodyInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.contentType = source["contentType"];
	        this.schema = this.convertValues(source["schema"], SchemaNode);
	        this.example = source["example"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class OperationRef {
	    key: string;
	    operationId: string;
	    hash: string;
	    tag: string;
	    deprecated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new OperationRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.operationId = source["operationId"];
	        this.hash = source["hash"];
	        this.tag = source["tag"];
	        this.deprecated = source["deprecated"];
	    }
	}
	export class Request {
	    id: string;
	    name: string;
	    description: string;
	    tags?: string[];
	    url: string;
	    method: string;
	    headers: string;
	    body: string;
	    bodyType: string;
	    queryParams: string;
	    folderId: string;
	    auth: engine.Auth;
	    examples: string;
	    vars: string;
	
	    static createFrom(source: any = {}) {
	        return new Request(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.tags = source["tags"];
	        this.url = source["url"];
	        this.method = source["method"];
	        this.headers = source["headers"];
	        this.body = source["body"];
	        this.bodyType = source["bodyType"];
	        this.queryParams = source["queryParams"];
	        this.folderId = source["folderId"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.examples = source["examples"];
	        this.vars = source["vars"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Folder {
	    id: string;
	    name: string;
	    isOpen: boolean;
	    parentId: string;
	
	    static createFrom(source: any = {}) {
	        return new Folder(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.isOpen = source["isOpen"];
	        this.parentId = source["parentId"];
	    }
	}
	export class Collection {
	    title: string;
	    version: string;
	    hash: string;
	    total: number;
	    folders: Folder[];
	    requests: Request[];
	    operations: OperationRef[];
	    variables: Record<string, string>;
	    warnings: string[];
	
	    static createFrom(source: any = {}) {
	        return new Collection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.version = source["version"];
	        this.hash = source["hash"];
	        this.total = source["total"];
	        this.folders = this.convertValues(source["folders"], Folder);
	        this.requests = this.convertValues(source["requests"], Request);
	        this.operations = this.convertValues(source["operations"], OperationRef);
	        this.variables = source["variables"];
	        this.warnings = source["warnings"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ContractResponse {
	    content: Record<string, any>;
	
	    static createFrom(source: any = {}) {
	        return new ContractResponse(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.content = source["content"];
	    }
	}
	export class ContractOperation {
	    key: string;
	    method: string;
	    path: string;
	    responses?: Record<string, ContractResponse>;
	
	    static createFrom(source: any = {}) {
	        return new ContractOperation(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.method = source["method"];
	        this.path = source["path"];
	        this.responses = this.convertValues(source["responses"], ContractResponse, true);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Contract {
	    basePaths: string[];
	    operations: ContractOperation[];
	    root: Record<string, any>;
	    cut?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Contract(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.basePaths = source["basePaths"];
	        this.operations = this.convertValues(source["operations"], ContractOperation);
	        this.root = source["root"];
	        this.cut = source["cut"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class ResponseInfo {
	    status: string;
	    description: string;
	    bodies: BodyInfo[];
	
	    static createFrom(source: any = {}) {
	        return new ResponseInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.description = source["description"];
	        this.bodies = this.convertValues(source["bodies"], BodyInfo);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ParameterInfo {
	    name: string;
	    in: string;
	    required: boolean;
	    description: string;
	    schema?: SchemaNode;
	    example: string;
	
	    static createFrom(source: any = {}) {
	        return new ParameterInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.in = source["in"];
	        this.required = source["required"];
	        this.description = source["description"];
	        this.schema = this.convertValues(source["schema"], SchemaNode);
	        this.example = source["example"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Operation {
	    key: string;
	    operationId: string;
	    method: string;
	    path: string;
	    summary: string;
	    tags: string[];
	    deprecated: boolean;
	    hash: string;
	
	    static createFrom(source: any = {}) {
	        return new Operation(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.operationId = source["operationId"];
	        this.method = source["method"];
	        this.path = source["path"];
	        this.summary = source["summary"];
	        this.tags = source["tags"];
	        this.deprecated = source["deprecated"];
	        this.hash = source["hash"];
	    }
	}
	export class Detail {
	    operation: Operation;
	    description: string;
	    parameters: ParameterInfo[];
	    bodyRequired: boolean;
	    bodies: BodyInfo[];
	    responses: ResponseInfo[];
	    security: string[];
	    request?: Request;
	
	    static createFrom(source: any = {}) {
	        return new Detail(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.operation = this.convertValues(source["operation"], Operation);
	        this.description = source["description"];
	        this.parameters = this.convertValues(source["parameters"], ParameterInfo);
	        this.bodyRequired = source["bodyRequired"];
	        this.bodies = this.convertValues(source["bodies"], BodyInfo);
	        this.responses = this.convertValues(source["responses"], ResponseInfo);
	        this.security = source["security"];
	        this.request = this.convertValues(source["request"], Request);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Info {
	    title: string;
	    description: string;
	    version: string;
	
	    static createFrom(source: any = {}) {
	        return new Info(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.description = source["description"];
	        this.version = source["version"];
	    }
	}
	
	
	
	export class Source {
	    text: string;
	    url: string;
	    path: string;
	
	    static createFrom(source: any = {}) {
	        return new Source(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.text = source["text"];
	        this.url = source["url"];
	        this.path = source["path"];
	    }
	}
	export class Query {
	    action: string;
	    source: Source;
	    offset: number;
	    limit: number;
	    keys: string[];
	    key: string;
	    name: string;
	
	    static createFrom(source: any = {}) {
	        return new Query(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.action = source["action"];
	        this.source = this.convertValues(source["source"], Source);
	        this.offset = source["offset"];
	        this.limit = source["limit"];
	        this.keys = source["keys"];
	        this.key = source["key"];
	        this.name = source["name"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Tag {
	    name: string;
	    description: string;
	
	    static createFrom(source: any = {}) {
	        return new Tag(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.description = source["description"];
	    }
	}
	export class Server {
	    url: string;
	    description: string;
	
	    static createFrom(source: any = {}) {
	        return new Server(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.description = source["description"];
	    }
	}
	export class Summary {
	    info: Info;
	    version: string;
	    hash: string;
	    servers: Server[];
	    tags: Tag[];
	    operations: Operation[];
	    schemas: string[];
	    security: string[];
	    variables: Record<string, string>;
	    warnings: string[];
	
	    static createFrom(source: any = {}) {
	        return new Summary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.info = this.convertValues(source["info"], Info);
	        this.version = source["version"];
	        this.hash = source["hash"];
	        this.servers = this.convertValues(source["servers"], Server);
	        this.tags = this.convertValues(source["tags"], Tag);
	        this.operations = this.convertValues(source["operations"], Operation);
	        this.schemas = source["schemas"];
	        this.security = source["security"];
	        this.variables = source["variables"];
	        this.warnings = source["warnings"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Reply {
	    error?: string;
	    hash?: string;
	    summary?: Summary;
	    collection?: Collection;
	    detail?: Detail;
	    schema?: SchemaNode;
	    contract?: Contract;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.hash = source["hash"];
	        this.summary = this.convertValues(source["summary"], Summary);
	        this.collection = this.convertValues(source["collection"], Collection);
	        this.detail = this.convertValues(source["detail"], Detail);
	        this.schema = this.convertValues(source["schema"], SchemaNode);
	        this.contract = this.convertValues(source["contract"], Contract);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	
	
	

}

export namespace requests {
	
	export class AuthorizationResult {
	    code: string;
	    codeVerifier: string;
	    redirectUri: string;
	    issuer: string;
	    accessToken: string;
	    idToken: string;
	    expiresIn: string;
	
	    static createFrom(source: any = {}) {
	        return new AuthorizationResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.code = source["code"];
	        this.codeVerifier = source["codeVerifier"];
	        this.redirectUri = source["redirectUri"];
	        this.issuer = source["issuer"];
	        this.accessToken = source["accessToken"];
	        this.idToken = source["idToken"];
	        this.expiresIn = source["expiresIn"];
	    }
	}
	export class SentResponse {
	    status: string;
	    statusCode: number;
	    headers: engine.HeaderEntry[];
	    cookies: engine.CookieInfo[];
	    body: string;
	    bodyEncoding: string;
	    contentType: string;
	    size: number;
	    durationMs: number;
	    url: string;
	    truncated: boolean;
	    error: string;
	    protocol?: string;
	    streamEnd?: string;
	    timeline?: engine.Timeline;
	    sent?: engine.SentBody;
	    request?: engine.SentRequest;
	    simulated?: engine.Simulated;
	    proxy?: engine.ProxyDecision;
	    incomplete?: engine.Incomplete;
	    failed?: boolean;
	    notifications?: engine.Notification[];
	    unresolved?: string[];
	    outputSchema?: string;
	    localized?: locales.Message;
	    bodyPath?: string;
	
	    static createFrom(source: any = {}) {
	        return new SentResponse(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.statusCode = source["statusCode"];
	        this.headers = this.convertValues(source["headers"], engine.HeaderEntry);
	        this.cookies = this.convertValues(source["cookies"], engine.CookieInfo);
	        this.body = source["body"];
	        this.bodyEncoding = source["bodyEncoding"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	        this.durationMs = source["durationMs"];
	        this.url = source["url"];
	        this.truncated = source["truncated"];
	        this.error = source["error"];
	        this.protocol = source["protocol"];
	        this.streamEnd = source["streamEnd"];
	        this.timeline = this.convertValues(source["timeline"], engine.Timeline);
	        this.sent = this.convertValues(source["sent"], engine.SentBody);
	        this.request = this.convertValues(source["request"], engine.SentRequest);
	        this.simulated = this.convertValues(source["simulated"], engine.Simulated);
	        this.proxy = this.convertValues(source["proxy"], engine.ProxyDecision);
	        this.incomplete = this.convertValues(source["incomplete"], engine.Incomplete);
	        this.failed = source["failed"];
	        this.notifications = this.convertValues(source["notifications"], engine.Notification);
	        this.unresolved = source["unresolved"];
	        this.outputSchema = source["outputSchema"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	        this.bodyPath = source["bodyPath"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace responses {
	
	export class Limits {
	    perRequest: number;
	    bodyBytes: number;
	    total: number;
	
	    static createFrom(source: any = {}) {
	        return new Limits(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.perRequest = source["perRequest"];
	        this.bodyBytes = source["bodyBytes"];
	        this.total = source["total"];
	    }
	}
	export class Source {
	    kind: string;
	    name?: string;
	
	    static createFrom(source: any = {}) {
	        return new Source(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	    }
	}
	export class Record {
	    id: string;
	    at: string;
	    source: Source;
	    request?: number[];
	    response: engine.Response;
	    bodyOmitted?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Record(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.at = source["at"];
	        this.source = this.convertValues(source["source"], Source);
	        this.request = source["request"];
	        this.response = this.convertValues(source["response"], engine.Response);
	        this.bodyOmitted = source["bodyOmitted"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace rpc {
	
	export class ProtoFile {
	    name: string;
	    content: string;
	
	    static createFrom(source: any = {}) {
	        return new ProtoFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.content = source["content"];
	    }
	}
	export class Target {
	    address: string;
	    headers: string;
	    inherited?: engine.Layer[];
	    auth: engine.Auth;
	    variables: string;
	    options: engine.Options;
	    protos: ProtoFile[];
	    importRoots?: string[];
	    importSources?: ProtoFile[];
	
	    static createFrom(source: any = {}) {
	        return new Target(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.address = source["address"];
	        this.headers = source["headers"];
	        this.inherited = this.convertValues(source["inherited"], engine.Layer);
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.variables = source["variables"];
	        this.options = this.convertValues(source["options"], engine.Options);
	        this.protos = this.convertValues(source["protos"], ProtoFile);
	        this.importRoots = source["importRoots"];
	        this.importSources = this.convertValues(source["importSources"], ProtoFile);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Call {
	    target: Target;
	    method: string;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new Call(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.target = this.convertValues(source["target"], Target);
	        this.method = source["method"];
	        this.message = source["message"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Method {
	    name: string;
	    fullName: string;
	    inputType: string;
	    outputType: string;
	    clientStreaming: boolean;
	    serverStreaming: boolean;
	    skeleton: string;
	
	    static createFrom(source: any = {}) {
	        return new Method(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.fullName = source["fullName"];
	        this.inputType = source["inputType"];
	        this.outputType = source["outputType"];
	        this.clientStreaming = source["clientStreaming"];
	        this.serverStreaming = source["serverStreaming"];
	        this.skeleton = source["skeleton"];
	    }
	}
	
	export class Service {
	    name: string;
	    methods: Method[];
	
	    static createFrom(source: any = {}) {
	        return new Service(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.methods = this.convertValues(source["methods"], Method);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Schema {
	    source: string;
	    services: Service[];
	
	    static createFrom(source: any = {}) {
	        return new Schema(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.source = source["source"];
	        this.services = this.convertValues(source["services"], Service);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

export namespace runner {
	
	export class Summary {
	    requests: number;
	    passed: number;
	    failed: number;
	    skipped: number;
	    handled?: number;
	    notRun: number;
	    tests: number;
	    failedTests: number;
	    noChecks?: number;
	    badStatusNoChecks?: number;
	    undefined?: number;
	    retried?: number;
	
	    static createFrom(source: any = {}) {
	        return new Summary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.requests = source["requests"];
	        this.passed = source["passed"];
	        this.failed = source["failed"];
	        this.skipped = source["skipped"];
	        this.handled = source["handled"];
	        this.notRun = source["notRun"];
	        this.tests = source["tests"];
	        this.failedTests = source["failedTests"];
	        this.noChecks = source["noChecks"];
	        this.badStatusNoChecks = source["badStatusNoChecks"];
	        this.undefined = source["undefined"];
	        this.retried = source["retried"];
	    }
	}

}

export namespace scan {
	
	export class Options {
	    skipExamples: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Options(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.skipExamples = source["skipExamples"];
	    }
	}
	export class Query {
	    collection?: workspace.Collection;
	    options: Options;
	
	    static createFrom(source: any = {}) {
	        return new Query(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.collection = this.convertValues(source["collection"], workspace.Collection);
	        this.options = this.convertValues(source["options"], Options);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Location {
	    kind: string;
	    path: string;
	    field: string;
	    requestId?: string;
	
	    static createFrom(source: any = {}) {
	        return new Location(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.path = source["path"];
	        this.field = source["field"];
	        this.requestId = source["requestId"];
	    }
	}
	export class Finding {
	    // Go type: Location
	    location: any;
	    rule: string;
	    severity: string;
	    preview: string;
	    reason: string;
	    fingerprint: string;
	    localized?: locales.Message;
	
	    static createFrom(source: any = {}) {
	        return new Finding(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.location = this.convertValues(source["location"], null);
	        this.rule = source["rule"];
	        this.severity = source["severity"];
	        this.preview = source["preview"];
	        this.reason = source["reason"];
	        this.fingerprint = source["fingerprint"];
	        this.localized = this.convertValues(source["localized"], locales.Message);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Counts {
	    requests: number;
	    folders: number;
	    environments: number;
	
	    static createFrom(source: any = {}) {
	        return new Counts(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.requests = source["requests"];
	        this.folders = source["folders"];
	        this.environments = source["environments"];
	    }
	}
	export class Reply {
	    error?: string;
	    // Go type: Counts
	    scanned: any;
	    findings: Finding[];
	    truncated: number;
	
	    static createFrom(source: any = {}) {
	        return new Reply(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.error = source["error"];
	        this.scanned = this.convertValues(source["scanned"], null);
	        this.findings = this.convertValues(source["findings"], Finding);
	        this.truncated = source["truncated"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace secretconn {
	
	export class SecretConnection {
	    alias: string;
	    kind: string;
	    values: Record<string, string>;
	    stored?: string[];
	    disabled?: boolean;
	    color?: string;
	
	    static createFrom(source: any = {}) {
	        return new SecretConnection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.alias = source["alias"];
	        this.kind = source["kind"];
	        this.values = source["values"];
	        this.stored = source["stored"];
	        this.disabled = source["disabled"];
	        this.color = source["color"];
	    }
	}

}

export namespace secrets {
	
	export class Field {
	    name: string;
	    secret: boolean;
	    required: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Field(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.secret = source["secret"];
	        this.required = source["required"];
	    }
	}
	export class KindInfo {
	    name: string;
	    fields: Field[];
	    versions: boolean;
	    pairing: boolean;
	    unlocking: boolean;
	
	    static createFrom(source: any = {}) {
	        return new KindInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.fields = this.convertValues(source["fields"], Field);
	        this.versions = source["versions"];
	        this.pairing = source["pairing"];
	        this.unlocking = source["unlocking"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Ref {
	    provider: string;
	    path: string;
	    field?: string;
	    version?: string;
	
	    static createFrom(source: any = {}) {
	        return new Ref(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.provider = source["provider"];
	        this.path = source["path"];
	        this.field = source["field"];
	        this.version = source["version"];
	    }
	}

}

export namespace servers {
	
	export class CaptureState {
	    running: boolean;
	    address: string;
	    upstream: string;
	
	    static createFrom(source: any = {}) {
	        return new CaptureState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.address = source["address"];
	        this.upstream = source["upstream"];
	    }
	}
	export class MockState {
	    running: boolean;
	    address: string;
	    routes: mock.Route[];
	    log: mock.Entry[];
	
	    static createFrom(source: any = {}) {
	        return new MockState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.address = source["address"];
	        this.routes = this.convertValues(source["routes"], mock.Route);
	        this.log = this.convertValues(source["log"], mock.Entry);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace updates {
	
	export class CommandLine {
	    found: boolean;
	    version?: string;
	    older: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CommandLine(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.version = source["version"];
	        this.older = source["older"];
	    }
	}
	export class Release {
	    version: string;
	    url: string;
	    newer: boolean;
	    installs: boolean;
	    download?: string;
	
	    static createFrom(source: any = {}) {
	        return new Release(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.url = source["url"];
	        this.newer = source["newer"];
	        this.installs = source["installs"];
	        this.download = source["download"];
	    }
	}
	export class UpdateState {
	    phase: string;
	    version?: string;
	    received: number;
	    total: number;
	    failure?: string;
	    detail?: string;
	    method: string;
	    manager?: string;
	    asksPermission?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new UpdateState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.phase = source["phase"];
	        this.version = source["version"];
	        this.received = source["received"];
	        this.total = source["total"];
	        this.failure = source["failure"];
	        this.detail = source["detail"];
	        this.method = source["method"];
	        this.manager = source["manager"];
	        this.asksPermission = source["asksPermission"];
	    }
	}

}

export namespace window {
	
	export class WindowFrame {
	    adjustable: boolean;
	    frameless: boolean;
	    systemTitleBar: boolean;
	
	    static createFrom(source: any = {}) {
	        return new WindowFrame(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.adjustable = source["adjustable"];
	        this.frameless = source["frameless"];
	        this.systemTitleBar = source["systemTitleBar"];
	    }
	}

}

export namespace workspace {
	
	export class Change {
	    at: string;
	    session: string;
	    kind: string;
	    name: string;
	    id: string;
	    action: string;
	
	    static createFrom(source: any = {}) {
	        return new Change(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.at = source["at"];
	        this.session = source["session"];
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.id = source["id"];
	        this.action = source["action"];
	    }
	}
	export class Spec {
	    id: string;
	    name: string;
	    format: string;
	    text: string;
	
	    static createFrom(source: any = {}) {
	        return new Spec(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.format = source["format"];
	        this.text = source["text"];
	    }
	}
	export class FlowCase {
	    label?: string;
	    match?: string;
	    conditions?: FlowCheck[];
	    target?: string;
	
	    static createFrom(source: any = {}) {
	        return new FlowCase(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.label = source["label"];
	        this.match = source["match"];
	        this.conditions = this.convertValues(source["conditions"], FlowCheck);
	        this.target = source["target"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FlowCheck {
	    expression?: string;
	    operator?: string;
	    value?: string;
	    enabled?: boolean;
	    match?: string;
	    conditions?: FlowCheck[];
	
	    static createFrom(source: any = {}) {
	        return new FlowCheck(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.expression = source["expression"];
	        this.operator = source["operator"];
	        this.value = source["value"];
	        this.enabled = source["enabled"];
	        this.match = source["match"];
	        this.conditions = this.convertValues(source["conditions"], FlowCheck);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FlowRetry {
	    times?: number;
	    delayMs?: number;
	    until?: FlowCheck[];
	
	    static createFrom(source: any = {}) {
	        return new FlowRetry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.times = source["times"];
	        this.delayMs = source["delayMs"];
	        this.until = this.convertValues(source["until"], FlowCheck);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FlowInput {
	    target: string;
	    name: string;
	    value?: string;
	    step?: string;
	    source?: string;
	    path?: string;
	
	    static createFrom(source: any = {}) {
	        return new FlowInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.target = source["target"];
	        this.name = source["name"];
	        this.value = source["value"];
	        this.step = source["step"];
	        this.source = source["source"];
	        this.path = source["path"];
	    }
	}
	export class FlowStep {
	    id: string;
	    kind: string;
	    label?: string;
	    note?: string;
	    request?: string;
	    requestId?: string;
	    flow?: string;
	    flowId?: string;
	    times?: number;
	    delayMs?: number;
	    variables?: Record<string, string>;
	    inputs?: FlowInput[];
	    retry?: FlowRetry;
	    onFailure?: string;
	    values?: FlowValue[];
	    source?: string;
	    step?: string;
	    path?: string;
	    as?: string;
	    indexAs?: string;
	    match?: string;
	    conditions?: FlowCheck[];
	    until?: FlowCheck[];
	    cases?: FlowCase[];
	    timeoutMs?: number;
	    then?: string;
	    else?: string;
	    steps?: FlowStep[];
	    ms?: number;
	    outcome?: string;
	    message?: string;
	    next?: string;
	
	    static createFrom(source: any = {}) {
	        return new FlowStep(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.kind = source["kind"];
	        this.label = source["label"];
	        this.note = source["note"];
	        this.request = source["request"];
	        this.requestId = source["requestId"];
	        this.flow = source["flow"];
	        this.flowId = source["flowId"];
	        this.times = source["times"];
	        this.delayMs = source["delayMs"];
	        this.variables = source["variables"];
	        this.inputs = this.convertValues(source["inputs"], FlowInput);
	        this.retry = this.convertValues(source["retry"], FlowRetry);
	        this.onFailure = source["onFailure"];
	        this.values = this.convertValues(source["values"], FlowValue);
	        this.source = source["source"];
	        this.step = source["step"];
	        this.path = source["path"];
	        this.as = source["as"];
	        this.indexAs = source["indexAs"];
	        this.match = source["match"];
	        this.conditions = this.convertValues(source["conditions"], FlowCheck);
	        this.until = this.convertValues(source["until"], FlowCheck);
	        this.cases = this.convertValues(source["cases"], FlowCase);
	        this.timeoutMs = source["timeoutMs"];
	        this.then = source["then"];
	        this.else = source["else"];
	        this.steps = this.convertValues(source["steps"], FlowStep);
	        this.ms = source["ms"];
	        this.outcome = source["outcome"];
	        this.message = source["message"];
	        this.next = source["next"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FlowValue {
	    name: string;
	    value?: string;
	    step?: string;
	    source?: string;
	    path?: string;
	
	    static createFrom(source: any = {}) {
	        return new FlowValue(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.step = source["step"];
	        this.source = source["source"];
	        this.path = source["path"];
	    }
	}
	export class FlowVariable {
	    name: string;
	    type?: string;
	    value?: string;
	    input?: boolean;
	    required?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new FlowVariable(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.type = source["type"];
	        this.value = source["value"];
	        this.input = source["input"];
	        this.required = source["required"];
	    }
	}
	export class Flow {
	    id: string;
	    name: string;
	    description?: string;
	    maxSends?: number;
	    variables?: FlowVariable[];
	    outputs?: FlowValue[];
	    steps: FlowStep[];
	
	    static createFrom(source: any = {}) {
	        return new Flow(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.maxSends = source["maxSends"];
	        this.variables = this.convertValues(source["variables"], FlowVariable);
	        this.outputs = this.convertValues(source["outputs"], FlowValue);
	        this.steps = this.convertValues(source["steps"], FlowStep);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Settings {
	    description: string;
	    grpcImportRoots?: string;
	    grpcUploadedProtos?: string;
	    grpcUploadedAt?: string;
	    headers: string;
	    auth: engine.Auth;
	    preScript: string;
	    postScript: string;
	    assertions: string;
	    scriptTimeoutMs?: number;
	    notes?: string;
	    conditions: engine.Conditions;
	    proxy: engine.Proxy;
	
	    static createFrom(source: any = {}) {
	        return new Settings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.description = source["description"];
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.grpcUploadedProtos = source["grpcUploadedProtos"];
	        this.grpcUploadedAt = source["grpcUploadedAt"];
	        this.headers = source["headers"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.preScript = source["preScript"];
	        this.postScript = source["postScript"];
	        this.assertions = source["assertions"];
	        this.scriptTimeoutMs = source["scriptTimeoutMs"];
	        this.notes = source["notes"];
	        this.conditions = this.convertValues(source["conditions"], engine.Conditions);
	        this.proxy = this.convertValues(source["proxy"], engine.Proxy);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Environment {
	    id: string;
	    name: string;
	    variables: string;
	    color: string;
	    extends: string;
	    meta: string;
	    folderId?: string;
	    protected?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Environment(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.variables = source["variables"];
	        this.color = source["color"];
	        this.extends = source["extends"];
	        this.meta = source["meta"];
	        this.folderId = source["folderId"];
	        this.protected = source["protected"];
	    }
	}
	export class Folder {
	    id: string;
	    name: string;
	    parentId: string;
	    sortOrder: number;
	    variables: string;
	    color?: string;
	    tags?: string[];
	    description: string;
	    grpcImportRoots?: string;
	    grpcUploadedProtos?: string;
	    grpcUploadedAt?: string;
	    headers: string;
	    auth: engine.Auth;
	    preScript: string;
	    postScript: string;
	    assertions: string;
	    scriptTimeoutMs?: number;
	    notes?: string;
	    conditions: engine.Conditions;
	    proxy: engine.Proxy;
	    collectionVariables?: string;
	    collectionVariablesMeta?: string;
	
	    static createFrom(source: any = {}) {
	        return new Folder(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.parentId = source["parentId"];
	        this.sortOrder = source["sortOrder"];
	        this.variables = source["variables"];
	        this.color = source["color"];
	        this.tags = source["tags"];
	        this.description = source["description"];
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.grpcUploadedProtos = source["grpcUploadedProtos"];
	        this.grpcUploadedAt = source["grpcUploadedAt"];
	        this.headers = source["headers"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.preScript = source["preScript"];
	        this.postScript = source["postScript"];
	        this.assertions = source["assertions"];
	        this.scriptTimeoutMs = source["scriptTimeoutMs"];
	        this.notes = source["notes"];
	        this.conditions = this.convertValues(source["conditions"], engine.Conditions);
	        this.proxy = this.convertValues(source["proxy"], engine.Proxy);
	        this.collectionVariables = source["collectionVariables"];
	        this.collectionVariablesMeta = source["collectionVariablesMeta"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Request {
	    id: string;
	    name: string;
	    description: string;
	    tags?: string[];
	    url: string;
	    method: string;
	    headers: string;
	    body: string;
	    bodyType: string;
	    queryParams: string;
	    folderId: string;
	    graphqlQuery: string;
	    graphqlVariables: string;
	    auth: engine.Auth;
	    options: engine.Options;
	    extractors: string;
	    assertions: string;
	    examples: string;
	    preScript: string;
	    postScript: string;
	    grpcMethod: string;
	    grpcMessage: string;
	    grpcProtos: string;
	    grpcImportRoots?: string;
	    mcpMethod: string;
	    mcpTool: string;
	    mcpArguments: string;
	    socketProtocol: string;
	    socketMessages: string;
	    vars: string;
	    notes: string;
	    jsonDepth: string;
	    defaultView: string;
	    timestamp: string;
	    sortOrder: number;
	    linkedTo?: string;
	
	    static createFrom(source: any = {}) {
	        return new Request(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.tags = source["tags"];
	        this.url = source["url"];
	        this.method = source["method"];
	        this.headers = source["headers"];
	        this.body = source["body"];
	        this.bodyType = source["bodyType"];
	        this.queryParams = source["queryParams"];
	        this.folderId = source["folderId"];
	        this.graphqlQuery = source["graphqlQuery"];
	        this.graphqlVariables = source["graphqlVariables"];
	        this.auth = this.convertValues(source["auth"], engine.Auth);
	        this.options = this.convertValues(source["options"], engine.Options);
	        this.extractors = source["extractors"];
	        this.assertions = source["assertions"];
	        this.examples = source["examples"];
	        this.preScript = source["preScript"];
	        this.postScript = source["postScript"];
	        this.grpcMethod = source["grpcMethod"];
	        this.grpcMessage = source["grpcMessage"];
	        this.grpcProtos = source["grpcProtos"];
	        this.grpcImportRoots = source["grpcImportRoots"];
	        this.mcpMethod = source["mcpMethod"];
	        this.mcpTool = source["mcpTool"];
	        this.mcpArguments = source["mcpArguments"];
	        this.socketProtocol = source["socketProtocol"];
	        this.socketMessages = source["socketMessages"];
	        this.vars = source["vars"];
	        this.notes = source["notes"];
	        this.jsonDepth = source["jsonDepth"];
	        this.defaultView = source["defaultView"];
	        this.timestamp = source["timestamp"];
	        this.sortOrder = source["sortOrder"];
	        this.linkedTo = source["linkedTo"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Collection {
	    requests: Request[];
	    folders: Folder[];
	    environments: Environment[];
	    variables?: string;
	    variablesMeta?: string;
	    settings: Settings;
	    sharedOrder?: boolean;
	    flows?: Flow[];
	    specs?: Spec[];
	
	    static createFrom(source: any = {}) {
	        return new Collection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.requests = this.convertValues(source["requests"], Request);
	        this.folders = this.convertValues(source["folders"], Folder);
	        this.environments = this.convertValues(source["environments"], Environment);
	        this.variables = source["variables"];
	        this.variablesMeta = source["variablesMeta"];
	        this.settings = this.convertValues(source["settings"], Settings);
	        this.sharedOrder = source["sharedOrder"];
	        this.flows = this.convertValues(source["flows"], Flow);
	        this.specs = this.convertValues(source["specs"], Spec);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CommentAuthor {
	    name: string;
	    email: string;
	
	    static createFrom(source: any = {}) {
	        return new CommentAuthor(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.email = source["email"];
	    }
	}
	
	
	
	
	
	
	
	
	
	
	export class Problem {
	    path: string;
	    line: number;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new Problem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.line = source["line"];
	        this.message = source["message"];
	    }
	}
	
	

}

