import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsv } from "../src/live/csv.ts";

test("CSV parser preserves quoted commas and rejects malformed rows", () => {
  assert.deepEqual(parseCsv('name,amount_tzs\r\n"Guest, One",-5000\r\n'), [
    { name: "Guest, One", amount_tzs: "-5000" },
  ]);
  assert.throws(() => parseCsv("name,amount\nOnly one"), /column count/);
  assert.throws(() => parseCsv('name,amount\n"unclosed,500'), /Unclosed/);
});
test("accounting export preserves numeric amounts but neutralizes spreadsheet formulas", () => {
  const csv = toCsv(
    [{ amount_tzs: "-5000", description: '=HYPERLINK("bad")' }],
    ["amount_tzs", "description"],
  );
  assert.match(csv, /"-5000"/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.doesNotMatch(csv, /,"=HYPERLINK/);
});
