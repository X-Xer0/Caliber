// Shared CSV writer: quote escaping plus spreadsheet formula-injection
// guard (cells starting with =, +, -, @, tab, or CR get a leading quote).
export function escapeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsv(headers, rows) {
  return [
    headers.join(','),
    ...rows.map(row => row.map(escapeCsvCell).join(',')),
  ].join('\n');
}
