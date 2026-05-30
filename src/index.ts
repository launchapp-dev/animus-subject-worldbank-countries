import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-worldbank-countries";
const VERSION = "0.1.0";
const SUBJECT_KIND = "worldbank.country";
const DEFAULT_API_URL = "https://api.worldbank.org/v2";

interface Config {
  apiUrl: string;
  region?: string;
  incomeLevel?: string;
  lendingType?: string;
  localQuery?: string;
  limit: number;
}

interface WorldBankRef {
  id?: string;
  iso2code?: string;
  value?: string;
}

interface WorldBankCountry {
  id?: string;
  iso2Code?: string;
  name?: string;
  region?: WorldBankRef;
  adminregion?: WorldBankRef;
  incomeLevel?: WorldBankRef;
  lendingType?: WorldBankRef;
  capitalCity?: string;
  longitude?: string;
  latitude?: string;
}

interface WorldBankPage {
  page?: number;
  pages?: number;
  per_page?: number | string;
  total?: number;
}

type WorldBankResponse = [WorldBankPage, WorldBankCountry[]] | { message?: Array<{ id?: string; key?: string; value?: string }> };

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("WORLDBANK_COUNTRIES_API_URL"), DEFAULT_API_URL),
    region: optionalEnv("WORLDBANK_COUNTRIES_REGION"),
    incomeLevel: optionalEnv("WORLDBANK_COUNTRIES_INCOME_LEVEL"),
    lendingType: optionalEnv("WORLDBANK_COUNTRIES_LENDING_TYPE"),
    localQuery: optionalEnv("WORLDBANK_COUNTRIES_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("WORLDBANK_COUNTRIES_LIMIT"), 100, 1000),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalized(value: string | number | undefined, maxLength = 64): string | undefined {
  const trimmed = value === undefined ? undefined : String(value).trim();
  if (!trimmed) return undefined;
  const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug.slice(0, maxLength).replace(/-+$/g, "") || undefined;
}

function countryKey(country: WorldBankCountry): string {
  const key = country.id?.trim();
  if (!key) throw new Error("World Bank country record is missing id");
  return key;
}

function countrySubjectId(country: WorldBankCountry): string {
  return `${SUBJECT_KIND}:${encodePart(countryKey(country))}`;
}

function parseCountrySubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const country = decodePart(raw).trim();
  if (!country) throw new Error(`expected id '${SUBJECT_KIND}:<country-code>', got '${id}'`);
  return country;
}

function isAggregate(country: WorldBankCountry): boolean {
  return (country.region?.value ?? "").trim().toLowerCase() === "aggregates" || (country.incomeLevel?.value ?? "").trim().toLowerCase() === "aggregates";
}

function nativeStatus(country: WorldBankCountry): string {
  return isAggregate(country) ? "aggregate" : "country";
}

function statusFromRecord(_country: WorldBankCountry): SubjectStatus {
  return "ready";
}

function priorityFromRecord(country: WorldBankCountry): number {
  const income = (country.incomeLevel?.value ?? "").toLowerCase();
  if (income.includes("low income")) return 2;
  if (isAggregate(country)) return 4;
  return 3;
}

function coordinate(value: string | undefined): number | undefined {
  if (!value || !value.trim()) return undefined;
  const numberValue = Number.parseFloat(value);
  return Number.isFinite(numberValue) ? numberValue : undefined;
}

function titleFromRecord(country: WorldBankCountry): string {
  return `${country.name ?? countryKey(country)} (${countryKey(country)})`;
}

function descriptionFromRecord(country: WorldBankCountry): string {
  const parts = [
    country.region?.value ? `Region: ${country.region.value.trim()}` : undefined,
    country.incomeLevel?.value ? `Income level: ${country.incomeLevel.value}` : undefined,
    country.lendingType?.value ? `Lending type: ${country.lendingType.value}` : undefined,
    country.capitalCity ? `Capital: ${country.capitalCity}` : undefined,
  ].filter((value): value is string => Boolean(value && value.trim()));
  return parts.join(". ") || `World Bank country metadata for ${countryKey(country)}`;
}

function labelsFromRecord(config: Config, country: WorldBankCountry): string[] {
  const labels = new Set<string>(["worldbank", "country-metadata", nativeStatus(country), `country:${countryKey(country)}`]);
  const values: Array<[string, string | undefined]> = [
    ["iso2", country.iso2Code],
    ["region", country.region?.value],
    ["region-id", country.region?.id],
    ["admin-region", country.adminregion?.value],
    ["income", country.incomeLevel?.value],
    ["income-id", country.incomeLevel?.id],
    ["lending", country.lendingType?.value],
    ["lending-id", country.lendingType?.id],
  ];
  for (const [prefix, value] of values) {
    const slug = normalized(value, 56);
    if (slug) labels.add(`${prefix}:${slug}`);
  }
  if (config.region) labels.add(`query-region:${normalized(config.region, 56) ?? config.region}`);
  if (config.incomeLevel) labels.add(`query-income:${normalized(config.incomeLevel, 56) ?? config.incomeLevel}`);
  if (config.lendingType) labels.add(`query-lending:${normalized(config.lendingType, 56) ?? config.lendingType}`);
  return [...labels];
}

function subjectFromRecord(config: Config, country: WorldBankCountry, fetchedAt = new Date().toISOString()): Subject {
  const key = countryKey(country);
  return {
    id: countrySubjectId(country),
    kind: SUBJECT_KIND,
    title: titleFromRecord(country),
    description: descriptionFromRecord(country),
    status: statusFromRecord(country),
    created_at: fetchedAt,
    updated_at: fetchedAt,
    labels: labelsFromRecord(config, country),
    assignee: country.region?.value?.trim() || undefined,
    url: `https://data.worldbank.org/country/${encodePart(key.toLowerCase())}`,
    native_status: nativeStatus(country),
    priority: priorityFromRecord(country),
    custom: {
      id: key,
      iso2_code: country.iso2Code,
      name: country.name,
      region: country.region,
      adminregion: country.adminregion,
      income_level: country.incomeLevel,
      lending_type: country.lendingType,
      capital_city: country.capitalCity,
      longitude: coordinate(country.longitude),
      latitude: coordinate(country.latitude),
      raw: country,
    },
  };
}

function matchesConfiguredFilters(config: Config, country: WorldBankCountry): boolean {
  if (config.region && config.region !== country.region?.id && config.region !== country.region?.iso2code && config.region.toLowerCase() !== (country.region?.value ?? "").toLowerCase()) return false;
  if (config.incomeLevel && config.incomeLevel !== country.incomeLevel?.id && config.incomeLevel !== country.incomeLevel?.iso2code && config.incomeLevel.toLowerCase() !== (country.incomeLevel?.value ?? "").toLowerCase()) return false;
  if (config.lendingType && config.lendingType !== country.lendingType?.id && config.lendingType !== country.lendingType?.iso2code && config.lendingType.toLowerCase() !== (country.lendingType?.value ?? "").toLowerCase()) return false;
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    country.id,
    country.iso2Code,
    country.name,
    country.region?.id,
    country.region?.iso2code,
    country.region?.value,
    country.adminregion?.id,
    country.adminregion?.iso2code,
    country.adminregion?.value,
    country.incomeLevel?.id,
    country.incomeLevel?.iso2code,
    country.incomeLevel?.value,
    country.lendingType?.id,
    country.lendingType?.iso2code,
    country.lendingType?.value,
    country.capitalCity,
    nativeStatus(country),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, country: WorldBankCountry, params: SubjectListParams): boolean {
  if (!country.id || !matchesConfiguredFilters(config, country)) return false;
  const subject = subjectFromRecord(config, country);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class WorldBankCountriesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`World Bank countries API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async countries(path: string, limit: number): Promise<WorldBankCountry[]> {
    const response = await this.requestJson<WorldBankResponse>(path, { format: "json", per_page: limit });
    if (!Array.isArray(response)) {
      const message = response.message?.map((item) => item.value ?? item.key ?? item.id).filter(Boolean).join("; ") || "unknown World Bank API error";
      throw new Error(message);
    }
    return response[1] ?? [];
  }

  async list(): Promise<WorldBankCountry[]> {
    return this.countries("/country", this.config.limit);
  }

  async get(country: string): Promise<WorldBankCountry> {
    const records = await this.countries(`/country/${encodePart(country)}`, 1);
    const record = records.find((item) => item.id === country) ?? records[0];
    if (!record) throw new Error(`World Bank country not found: ${country}`);
    return record;
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: WorldBankCountriesClient; config: Config } | null = null;
  const runtime = (): { client: WorldBankCountriesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new WorldBankCountriesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list();
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromRecord(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromRecord(config, await client.get(parseCountrySubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["country", "aggregate"],
        status_dispatch_hints: [
          { native_status: "country", status: "ready" },
          { native_status: "aggregate", status: "ready" },
        ],
        custom_fields: ["id", "iso2_code", "name", "region", "adminregion", "income_level", "lending_type", "capital_city", "longitude", "latitude", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.countries("/country", 1);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  WorldBankCountriesClient,
  coordinate,
  countryKey,
  countrySubjectId,
  descriptionFromRecord,
  isAggregate,
  labelsFromRecord,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseCountrySubjectId,
  priorityFromRecord,
  statusFromRecord,
  subjectFromRecord,
  titleFromRecord,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "World Bank country metadata subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "WORLDBANK_COUNTRIES_API_URL", description: `Optional World Bank API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "WORLDBANK_COUNTRIES_REGION", description: "Optional region filter by id, iso2code, or exact region name.", required: false },
    { name: "WORLDBANK_COUNTRIES_INCOME_LEVEL", description: "Optional income-level filter by id, iso2code, or exact income-level name.", required: false },
    { name: "WORLDBANK_COUNTRIES_LENDING_TYPE", description: "Optional lending-type filter by id, iso2code, or exact lending-type name.", required: false },
    { name: "WORLDBANK_COUNTRIES_LOCAL_QUERY", description: "Optional local text query applied to countries after fetch.", required: false },
    { name: "WORLDBANK_COUNTRIES_LIMIT", description: "Optional maximum country count from 1 to 1000. Defaults to 100.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
