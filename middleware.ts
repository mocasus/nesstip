import {
  MemoryStateStore,
  UpstashRedisStateStore,
  configFromEnv,
  handleRequest,
  validateConfig,
  type EnvRecord,
  type StateStore,
} from "./edge-trap/core/index.js";

interface EdgeEvent {
  waitUntil?: (promise: Promise<unknown>) => void;
}

const DEFAULT_SAFE_UAS = [
  "UptimeRobot",
  "cron-job.org",
  "Googlebot",
  "Bingbot",
  "WhatsApp",
  "facebookexternalhit",
  "Twitterbot",
];

const BYPASS_EXACT = new Set([
  "/api/health",
  "/api/cron",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/sw.js",
  "/og-image.png",
  "/favicon.svg",
  "/favicon.ico",
  "/favicon-48.png",
]);

const BYPASS_PREFIXES = ["/assets/", "/logo-", "/favicon"];

const fallbackMemoryStore = new MemoryStateStore();

function getEnv(): EnvRecord {
  const proc = (globalThis as { process?: { env?: EnvRecord } }).process;
  return proc?.env ?? {};
}

function resolveStore(env: EnvRecord): StateStore {
  const redisUrl = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const redisToken = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (
    typeof redisUrl === "string" &&
    redisUrl.length > 0 &&
    typeof redisToken === "string" &&
    redisToken.length > 0
  ) {
    return new UpstashRedisStateStore({ url: redisUrl, token: redisToken });
  }
  return fallbackMemoryStore;
}

function shouldBypass(pathname: string): boolean {
  if (BYPASS_EXACT.has(pathname)) return true;
  return BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function buildSafeTrapConfig(env: EnvRecord) {
  const cfg = configFromEnv(env);

  // Privacy-first default: hash visitor IPs in logs unless explicitly disabled.
  if (env.AGENT_TRAP_HASH_IPS_IN_LOGS === undefined) {
    cfg.hashIpsInLogs = true;
  }

  // Campus Wi-Fi NAT safety: avoid trapping shared UNNES IPs unless overridden.
  if (env.AGENT_TRAP_IP_BUCKET_WEIGHT_PERCENT === undefined) {
    cfg.scoring.ipBucketWeightPercent = 30;
  }
  if (env.AGENT_TRAP_SUBNET_BUCKET_WEIGHT_PERCENT === undefined) {
    cfg.scoring.subnetBucketWeightPercent = 0;
  }

  // Always preserve monitoring, cron, and social preview bots.
  const mergedUas = new Set([...DEFAULT_SAFE_UAS, ...cfg.allowlist.userAgents]);
  cfg.allowlist.userAgents = [...mergedUas];

  // Fail-open guard: never take down the site with HTTP 500 if enforce mode
  // is toggled before AGENT_TRAP_CANARY_SECRET is configured properly.
  const err = validateConfig(cfg, { requireUpstream: false });
  if (err && cfg.mode === "enforce") {
    console.warn(`[agent-trap] Downgrading to monitor mode: ${err}`);
    cfg.mode = "monitor";
    if (!cfg.canary.secret) {
      cfg.canary.secret = "change-me-in-production";
    }
  }

  return cfg;
}

export function createNesstipTrapHandler(
  env: EnvRecord,
  customStore?: StateStore,
  options?: { sleepFn?: (ms: number) => Promise<void>; nowFn?: () => number }
) {
  const appConfig = buildSafeTrapConfig(env);
  const store = customStore ?? resolveStore(env);

  return async function handle(
    request: Request,
    event?: EdgeEvent
  ): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (shouldBypass(pathname)) {
      return new Response(null, { headers: { "x-middleware-next": "1" } });
    }

    // Fail-open if config still has any unexpected error.
    if (validateConfig(appConfig, { requireUpstream: false })) {
      return new Response(null, { headers: { "x-middleware-next": "1" } });
    }

    return handleRequest(request, appConfig, store, {
      waitUntil: event?.waitUntil ? (p) => event.waitUntil?.(p) : undefined,
      sleepFn: options?.sleepFn,
      nowFn: options?.nowFn,
      forwardRequest: async () =>
        new Response(null, { headers: { "x-middleware-next": "1" } }),
    });
  };
}

export default async function middleware(
  request: Request,
  event?: EdgeEvent
): Promise<Response> {
  const handle = createNesstipTrapHandler(getEnv());
  return handle(request, event);
}

export const config = {
  matcher: [
    "/((?!assets/|sw\\.js|manifest\\.webmanifest|favicon|logo-|og-image\\.png|robots\\.txt|sitemap\\.xml|api/health|api/cron).*)",
  ],
};
