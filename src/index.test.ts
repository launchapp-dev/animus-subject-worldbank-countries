import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://api.worldbank.org/v2",
  limit: 100,
};

const aruba = {
  id: "ABW",
  iso2Code: "AW",
  name: "Aruba",
  region: { id: "LCN", iso2code: "ZJ", value: "Latin America & Caribbean " },
  adminregion: { id: "", iso2code: "", value: "" },
  incomeLevel: { id: "HIC", iso2code: "XD", value: "High income" },
  lendingType: { id: "LNX", iso2code: "XX", value: "Not classified" },
  capitalCity: "Oranjestad",
  longitude: "-70.0167",
  latitude: "12.5167",
};

const aggregate = {
  id: "AFE",
  iso2Code: "ZH",
  name: "Africa Eastern and Southern",
  region: { id: "NA", iso2code: "NA", value: "Aggregates" },
  adminregion: { id: "", iso2code: "", value: "" },
  incomeLevel: { id: "NA", iso2code: "NA", value: "Aggregates" },
  lendingType: { id: "", iso2code: "", value: "Aggregates" },
  capitalCity: "",
  longitude: "",
  latitude: "",
};

describe("World Bank country helpers", () => {
  it("builds and parses ids", () => {
    expect(countryKey(aruba)).toBe("ABW");
    expect(countrySubjectId(aruba)).toBe("worldbank.country:ABW");
    expect(parseCountrySubjectId("worldbank.country:ABW")).toBe("ABW");
    expect(parseCountrySubjectId("ABW")).toBe("ABW");
  });

  it("maps countries to subjects", () => {
    const subject = subjectFromRecord(config, aruba, "2026-05-30T00:00:00.000Z");
    expect(subject.id).toBe("worldbank.country:ABW");
    expect(subject.kind).toBe("worldbank.country");
    expect(subject.title).toBe("Aruba (ABW)");
    expect(subject.status).toBe("ready");
    expect(subject.native_status).toBe("country");
    expect(subject.priority).toBe(3);
    expect(subject.assignee).toBe("Latin America & Caribbean");
    expect(subject.custom?.latitude).toBe(12.5167);
  });

  it("formats status, text, coordinates, and priority", () => {
    expect(isAggregate(aruba)).toBe(false);
    expect(isAggregate(aggregate)).toBe(true);
    expect(nativeStatus(aggregate)).toBe("aggregate");
    expect(statusFromRecord(aruba)).toBe("ready");
    expect(priorityFromRecord({ ...aruba, incomeLevel: { id: "LIC", value: "Low income" } })).toBe(2);
    expect(priorityFromRecord(aggregate)).toBe(4);
    expect(coordinate("-70.0167")).toBe(-70.0167);
    expect(coordinate("")).toBeUndefined();
    expect(titleFromRecord(aruba)).toBe("Aruba (ABW)");
    expect(descriptionFromRecord(aruba)).toContain("Capital: Oranjestad");
  });

  it("labels and filters countries", () => {
    expect(labelsFromRecord(config, aruba)).toContain("region:latin-america-caribbean");
    expect(labelsFromRecord(config, aruba)).toContain("income:high-income");
    expect(matchesConfiguredFilters({ ...config, region: "LCN" }, aruba)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, incomeLevel: "High income" }, aruba)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, lendingType: "IBD" }, aruba)).toBe(false);
    expect(matchesConfiguredFilters({ ...config, localQuery: "oranjestad" }, aruba)).toBe(true);
    expect(matchesFilters(config, aruba, { labels_all: ["worldbank", "country:ABW"] })).toBe(true);
    expect(matchesFilters(config, aruba, { status: ["done"] })).toBe(false);
  });
});
