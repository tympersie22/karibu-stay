export function parseCsv(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted && char === '"' && input[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2)
    throw new Error("CSV needs a header and at least one row");
  const headers = rows[0].map((value) =>
    value.replace(/^\uFEFF/, "").toLowerCase(),
  );
  if (
    headers.some((value) => !value) ||
    new Set(headers).size !== headers.length
  )
    throw new Error("CSV headers must be unique and nonempty");
  return rows.slice(1).map((values) => {
    if (values.length !== headers.length)
      throw new Error("CSV column count differs from header");
    return Object.fromEntries(
      headers.map((header, index) => [header, values[index]]),
    );
  });
}

export function toCsv(
  rows: Record<string, unknown>[],
  headers: string[],
): string {
  const safe = (value: unknown, header: string) => {
    let string = value == null ? "" : String(value);
    if (
      /^[=+\-@]/.test(string) &&
      !(header === "amount_tzs" && /^-?\d+$/.test(string))
    )
      string = `'${string}`;
    return `"${string.replaceAll('"', '""')}"`;
  };
  return [
    headers.join(","),
    ...rows.map((row) =>
      headers.map((header) => safe(row[header], header)).join(","),
    ),
  ].join("\r\n");
}
