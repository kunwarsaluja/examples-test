/** Shared utilities for query-index driven blocks. */

export function createTag(tag, attributes = {}, content = null) {
  const el = document.createElement(tag);
  Object.entries(attributes).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    el.setAttribute(key, String(value));
  });
  if (content !== null && content !== undefined) {
    if (Array.isArray(content)) {
      content.forEach((item) => {
        if (item != null) el.append(item);
      });
    } else {
      el.append(content);
    }
  }
  return el;
}

export const QUERY_INDEX_PAGE_SIZE = 500;

function toTimestamp(value) {
  const normalized = String(value ?? '').trim();
  if (!normalized) return NaN;
  const numeric = /^[0-9]+(?:\.[0-9]+)?$/.test(normalized);
  const number = Number(normalized);
  const timestamp = numeric
    ? number * (number < 1e12 ? 1000 : 1)
    : Date.parse(normalized);
  const date = new Date(timestamp);
  // Reject impossible days such as 2024-02-30, which Date.parse rolls into the next month.
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)
    && !(Number.isFinite(timestamp) && date.toISOString().startsWith(normalized))) return NaN;
  return date.getUTCFullYear() >= 1970 ? date.getTime() : NaN;
}

export function formatDate(dateValue) {
  const timestamp = toTimestamp(dateValue);
  if (!Number.isFinite(timestamp)) return '';

  // Date-only values are UTC midnight; show them in UTC so the authored day doesn't shift.
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(dateValue).trim());
  return new Date(timestamp).toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...(dateOnly && { timeZone: 'UTC' }),
  });
}

export function normalizePath(path = '') {
  if (!path) return '#';
  return path.startsWith('/') ? path : `/${path}`;
}

export function parseKeywords(raw) {
  if (raw == null || raw === '') return [];
  const values = Array.isArray(raw) ? raw : [raw];
  return values
    .flatMap((value) => String(value).split(','))
    .map((keyword) => keyword.trim().toLowerCase())
    .filter(Boolean);
}

/** Skip utility / noindex rows from query-index driven blocks. */
export function isQueryableRow(row) {
  if (!row?.path || !row?.title) return false;
  const robots = String(row.robots || '').toLowerCase();
  return !robots.includes('noindex');
}

function firstValidTimestamp(values) {
  return values.map(toTimestamp).find(Number.isFinite) ?? 0;
}

/**
 * The authored publication date, in the order a card renders it. Sort with this
 * wherever the same row shows its date, so the order matches what the reader sees.
 */
export function getPublishedTimestamp(entry = {}) {
  return firstValidTimestamp([entry.date, entry.publisheddate, entry.lastModified]);
}

/**
 * One page of query-index rows plus the row count the index reports, so a caller
 * walking the whole index can stop on the last full page instead of asking for a
 * page past the end.
 * @returns {Promise<{data: Object[], total: number}>}
 */
export async function fetchQueryIndexBatch(offset, limit, baseUrl = '') {
  const path = `/query-index.json?offset=${offset}&limit=${limit}`;
  const url = baseUrl ? `${String(baseUrl).replace(/\/+$/, '')}${path}` : path;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Query index request failed: ${resp.status}`);
  const json = await resp.json();
  if (!Array.isArray(json?.data)) throw new Error('Invalid query index data');
  return { data: json.data, total: Number(json.total) || 0 };
}
