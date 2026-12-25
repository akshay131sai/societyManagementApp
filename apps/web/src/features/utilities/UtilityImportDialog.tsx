import { Download, FileSpreadsheet, Upload } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import { NFButton, NFField, NFInput } from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import type { Flat, Utility } from "@/types";

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export default function UtilityImportDialog({
  open,
  utility,
  unit,
  onClose,
  onSaved,
}: {
  open: boolean;
  utility: Utility;
  unit: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [flats, setFlats] = React.useState<Flat[]>([]);
  const [readingDate, setReadingDate] = React.useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [summary, setSummary] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setErrors([]);
    setSummary(null);
    setFile(null);

    (async () => {
      const items: Flat[] = [];
      let p = 1;
      while (true) {
        try {
          const res = await api.get<Page<Flat>>("/flats", { page: p, limit: 100 });
          items.push(...res.items);
          if (p >= res.pages || res.items.length === 0) break;
          p += 1;
        } catch {
          break;
        }
      }
      setFlats(items);
    })();
  }, [open]);

  function downloadTemplate() {
    const header = "flat_number,reading";
    const rows = flats.map((f) => `${f.flat_number},`);
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sample-${utility}-readings.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    setSummary(null);

    if (!file) {
      setErrors(["Choose a CSV file (Excel-compatible) to import."]);
      return;
    }

    setBusy(true);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        setErrors(["The file must include a header row and at least one reading row."]);
        setBusy(false);
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const flatIdx = headers.indexOf("flat_number");
      const readingIdx = headers.indexOf("reading");

      if (flatIdx === -1 || readingIdx === -1) {
        setErrors(["Required columns missing: flat_number and reading."]);
        setBusy(false);
        return;
      }

      const flatByNumber = new Map<string, string>();
      flats.forEach((f) => flatByNumber.set(f.flat_number.trim().toLowerCase(), f.id));

      const rowErrors: string[] = [];
      let createdCount = 0;

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseCsvLine(lines[i]);
        const flatNumber = (cols[flatIdx] ?? "").trim();
        const readingRaw = (cols[readingIdx] ?? "").trim();

        // Skip rows where the user didn't enter a reading yet
        if (!flatNumber || !readingRaw) continue;

        const flatId = flatByNumber.get(flatNumber.toLowerCase());
        if (!flatId) {
          rowErrors.push(`Row ${i + 1}: flat "${flatNumber}" was not found.`);
          continue;
        }

        const value = Number(readingRaw);
        if (!Number.isFinite(value) || value < 0) {
          rowErrors.push(`Row ${i + 1} (${flatNumber}): enter a valid reading value.`);
          continue;
        }

        try {
          await api.post(`/${utility}/readings`, {
            flat_id: flatId,
            reading_date: readingDate,
            current_reading: value,
          });
          createdCount += 1;
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to save reading.";
          rowErrors.push(`Flat ${flatNumber}: ${msg}`);
        }
      }

      if (createdCount > 0) {
        onSaved();
      }
      if (rowErrors.length > 0) {
        if (createdCount > 0) setSummary(`Imported ${createdCount} reading(s).`);
        setErrors(rowErrors);
      } else if (createdCount > 0) {
        onClose();
      } else {
        setErrors(["No readings found to import. Enter values in the reading column."]);
      }
    } catch {
      setErrors(["Could not read the uploaded file. Please use a valid .csv file."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <NFDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Import ${utility} readings (Excel / CSV)`}
      description={`Download the template pre-filled with all ${flats.length} flat number(s), enter the meter reading (${unit}) for each flat, and upload the .csv file.`}
    >
      <form onSubmit={handleImport} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-sidebar)] px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-[var(--nf-text)]">
            <FileSpreadsheet className="size-4 text-[var(--nf-primary)]" aria-hidden />
            <span>Pre-filled with all flat numbers</span>
          </div>
          <NFButton type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
            <Download className="size-3.5" /> Download template
          </NFButton>
        </div>

        <NFField label="Reading date" required>
          <NFInput
            type="date"
            value={readingDate}
            onChange={(e) => setReadingDate(e.target.value)}
            required
          />
        </NFField>

        <NFField
          label="Upload file (.csv)"
          hint="Export your Excel sheet as CSV UTF-8 and upload it here."
          required
        >
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setErrors([]);
              setSummary(null);
            }}
            className="block w-full cursor-pointer rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-3 py-2 text-sm text-[var(--nf-text)] file:mr-3 file:rounded-full file:border-0 file:bg-[var(--nf-primary-subtle)] file:px-3 file:py-1 file:text-xs file:font-medium file:text-[var(--nf-primary)]"
          />
        </NFField>

        {summary && (
          <div
            role="status"
            className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-success)]/30 bg-[var(--nf-success-subtle)] px-3.5 py-2.5 text-sm text-[var(--nf-success)]"
          >
            {summary}
          </div>
        )}

        {errors.length > 0 && (
          <div
            role="alert"
            className="max-h-40 space-y-1 overflow-y-auto rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3.5 py-2.5 text-xs text-[var(--nf-danger)]"
          >
            {errors.map((err, idx) => (
              <p key={idx}>{err}</p>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <NFButton type="button" variant="ghost" onClick={onClose}>
            Close
          </NFButton>
          <NFButton type="submit" loading={busy} disabled={!file}>
            <Upload className="size-4" /> Import readings
          </NFButton>
        </div>
      </form>
    </NFDialog>
  );
}
