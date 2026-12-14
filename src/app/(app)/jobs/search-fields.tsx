"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Country } from "@/lib/job-search/countries";
import { currencyOfCountry } from "@/lib/job-search/currencies";
import { EXPERIENCE_LEVELS, PAY_MIN_MOST, POSTED_WITHIN, RADII_KM, type JobSource, type RadiusKm, type SearchQuery } from "@/lib/job-search/search";
import { portalNames, sourceCovers, sourceInfo } from "@/lib/job-search/sources";

// A search's fields, as Find jobs asks them (E14-6) and Settings → Job agent
// saves its search (E16-7).

export type SearchFieldErrors = { keywords?: string; country?: string };

/**
 * The country against the portals switched on (#517): an `error` when none
 * of them lists jobs there, else a `note` naming those that don't, since a
 * search asks all of them.
 */
export function countryCoverage(sources: readonly JobSource[], query: SearchQuery, countries: readonly Country[]): { error?: string; note?: string } {
  const missing = query.country ? sources.filter((source) => !sourceCovers(source, query.country)) : [];
  if (missing.length === 0) return {};
  const name = countries.find((country) => country.code === query.country)?.name ?? query.country.toUpperCase();
  if (missing.length === sources.length) return { error: sources.length === 1 ? `${portalNames(sources)} 不提供 ${name} 的职位。` : `你启用的门户都不提供 ${name} 的职位。` };
  return { note: `${portalNames(missing)} 不提供 ${name} 的职位。` };
}

/**
 * The distance against the portals switched on (#517): off only when none
 * of them takes one, else a note naming those that ignore it.
 */
function distanceSupport(sources: readonly JobSource[]): { off: boolean; note?: string } {
  const without = sources.filter((source) => !sourceInfo(source).radius);
  if (without.length === 0) return { off: false };
  if (without.length === sources.length) return { off: true, note: sources.length === 1 ? `${portalNames(sources)} 没有距离筛选` : "你启用的门户都没有距离筛选" };
  return { off: false, note: `${portalNames(without)} 会忽略距离` };
}

/** What, Where, Country, Within, Posted and Level, for a grid; Remote only is RemoteOnlyField. */
export function SearchFields({
  value,
  onChange,
  sources,
  countries,
  errors = {},
  onBlur,
}: {
  value: SearchQuery;
  onChange: (patch: Partial<SearchQuery>) => void;
  /** The portals switched on: a search asks all of them. */
  sources: readonly JobSource[];
  countries: readonly Country[];
  errors?: SearchFieldErrors;
  /** For text fields that save once typing is done. */
  onBlur?: () => void;
}) {
  const coverage = countryCoverage(sources, value, countries);
  const distance = distanceSupport(sources);
  return (
    <>
      <Input
        label="职位关键词"
        className="sm:col-span-2 lg:col-span-1"
        value={value.keywords}
        placeholder="职位、技能或公司"
        error={errors.keywords}
        onChange={(event) => onChange({ keywords: event.target.value })}
        onBlur={onBlur}
      />
      <Input label="地点" value={value.place} placeholder="城市或地区" onChange={(event) => onChange({ place: event.target.value })} onBlur={onBlur} />
      <Select label="国家" value={value.country} hint={coverage.note} error={errors.country ?? coverage.error} onChange={(event) => onChange({ country: event.target.value })}>
        <option value="">选择国家</option>
        {countries.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </Select>
      <Select
        label="范围"
        value={value.radiusKm === null ? "any" : String(value.radiusKm)}
        disabled={distance.off || !value.place.trim()}
        hint={distance.off ? distance.note : value.place.trim() ? distance.note : "请先填写地点"}
        onChange={(event) => onChange({ radiusKm: event.target.value === "any" ? null : (Number(event.target.value) as RadiusKm) })}
      >
        {RADII_KM.map((km) => (
          <option key={km} value={km}>
            {km} km
          </option>
        ))}
        {/* No radius sent at all: for a portal where one breaks the search (public #138). */}
        <option value="any">不限距离</option>
      </Select>
      <Select label="发布时间" value={value.postedWithin} onChange={(event) => onChange({ postedWithin: event.target.value as SearchQuery["postedWithin"] })}>
        {POSTED_WITHIN.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <Select
        label="职级"
        hint="根据每个职位的标题和要求的年限判断"
        value={value.experience ?? "any"}
        // A new lowest level starts as the only one; "Up to" widens it.
        onChange={(event) => onChange({ experience: event.target.value as SearchQuery["experience"], experienceTo: undefined })}
      >
        {EXPERIENCE_LEVELS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      {value.experience && value.experience !== "any" && (
        <Select
          label="最高到"
          hint="用于选择范围，例如“高级 至 负责人 / 总监”"
          value={value.experienceTo ?? value.experience}
          onChange={(event) => onChange({ experienceTo: event.target.value === value.experience ? undefined : (event.target.value as SearchQuery["experienceTo"]) })}
        >
          {EXPERIENCE_LEVELS.slice(EXPERIENCE_LEVELS.findIndex((option) => option.value === value.experience)).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )}
      <PayFields value={value} onChange={onChange} onBlur={onBlur} />
    </>
  );
}

/**
 * "Pays at least" (E37-4, public issue 113): a yearly amount in the currency
 * of the country searched, and, once there's one, what to do with a range
 * that only reaches it at its top, a posting without a salary and one in
 * another currency. A posting under it never enters Positions.
 */
function PayFields({ value, onChange, onBlur }: { value: SearchQuery; onChange: (patch: Partial<SearchQuery>) => void; onBlur?: () => void }) {
  const currency = currencyOfCountry(value.country);
  const amount = (typed: string) => {
    const digits = typed.replace(/\D/g, "");
    const number = digits ? Math.min(Number(digits), PAY_MIN_MOST) : 0;
    // Without an amount its options mean nothing, so they go with it.
    onChange(number > 0 ? { payMin: number } : { payMin: undefined, payReach: undefined, payNeedsSalary: undefined, payNeedsCurrency: undefined });
  };
  return (
    <>
      <Input
        label="年薪至少"
        inputMode="numeric"
        value={value.payMin ? value.payMin.toLocaleString("en-US") : ""}
        placeholder="不限"
        hint={currency ? `年薪，单位为 ${currency}：即你搜索国家使用的货币，不做换算。` : "年薪，单位为你所选国家的货币。"}
        onChange={(event) => amount(event.target.value)}
        onBlur={onBlur}
      />
      {value.payMin !== undefined && (
        <fieldset className="flex flex-col gap-2 sm:col-span-2 lg:col-span-3">
          <legend className="mb-1 text-label text-muted">当职位…</legend>
          <Checkbox
            label="只有薪资上限达到这个数时，也保留"
            hint="否则要求薪资下限也达到。"
            checked={value.payReach === true}
            onChange={(event) => onChange({ payReach: event.target.checked ? true : undefined })}
          />
          <Checkbox
            label="没有写薪资，也保留"
            hint="大多数职位都不写。"
            checked={value.payNeedsSalary !== true}
            onChange={(event) => onChange({ payNeedsSalary: event.target.checked ? undefined : true })}
          />
          <Checkbox
            label="用其他货币支付，也保留"
            hint="因为不做换算，无法比较。"
            checked={value.payNeedsCurrency !== true}
            onChange={(event) => onChange({ payNeedsCurrency: event.target.checked ? undefined : true })}
          />
        </fieldset>
      )}
    </>
  );
}

/** "Remote only", with what it means on Adzuna, which has no such filter. */
export function RemoteOnlyField({ value, onChange, sources }: { value: SearchQuery; onChange: (patch: Partial<SearchQuery>) => void; sources: readonly JobSource[] }) {
  return (
    <Checkbox
      label="仅远程"
      checked={value.remoteOnly}
      onChange={(event) => onChange({ remoteOnly: event.target.checked })}
      hint={sources.includes("ADZUNA") && value.remoteOnly ? "Adzuna 没有远程筛选，因此会在搜索词里加上“remote”。" : undefined}
    />
  );
}
