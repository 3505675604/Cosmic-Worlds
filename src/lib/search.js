export function normalizeSearchText(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildSearchText(info) {
  return normalizeSearchText([
    info.id,
    info.title,
    info.name,
    info.latin,
    info.designation,
    info.kicker,
    info.detail
  ].filter(Boolean).join(' '));
}
