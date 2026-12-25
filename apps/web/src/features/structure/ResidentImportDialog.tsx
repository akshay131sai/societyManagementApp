import { Download, FileSpreadsheet, Upload } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import { NFButton, NFField } from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import type { Flat } from "@/types";

const SAMPLE_CSV = [
  "flat_number,full_name,email,phone,resident_type,is_primary",
  "A-101,Rahul Sharma,rahul.sharma@example.com,9876543210,OWNER,true",
  "A-102,Priya Nair,priya.nair@example.com,9876501234,TENANT,true",
  "A-103,Amit Verma,amit.verma@example.com,9820011223,OWNER,false",
].join("\n");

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

export default function ResidentImportDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [summary, setSummary] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setErrors([]);
    setSummary(null);
    setFile(null);
  }, [open]);

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample-residents-import.csv";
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
        setErrors(["The file must include a header row and at least one resident row."]);
        setBusy(false);
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const flatIdx = headers.indexOf("flat_number");
      const nameIdx = headers.indexOf("full_name");
      const emailIdx = headers.indexOf("email");
      const phoneIdx = headers.indexOf("phone");
      const typeIdx = headers.indexOf("resident_type");
      const primaryIdx = headers.indexOf("is_primary");

      if (flatIdx === -1 || nameIdx === -1) {
        setErrors(["Required columns missing: flat_number and full_name."]);
        setBusy(false);
        return;
      }

      // Build flat_number -> flat_id lookup across all pages (limit 100)
      const flatByNumber = new Map<string, string>();
      let p = 1;
      while (true) {
        const res = await api.get<Page<Flat>>("/flats", { page: p, limit: 100 });
        res.items.forEach((f) => flatByNumber.set(f.flat_number.trim().toLowerCase(), f.id));
        if (p >= res.pages || res.items.length === 0) break;
        p += 1;
      }

      const rowErrors: string[] = [];
      let createdCount = 0;

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseCsvLine(lines[i]);
        const flatNumber = (cols[flatIdx] ?? "").trim();
        const fullName = (cols[nameIdx] ?? "").trim();
        const email = emailIdx >= 0 ? (cols[emailIdx] ?? "").trim() : "";
        const phone = phoneIdx >= 0 ? (cols[phoneIdx] ?? "").trim() : "";
        const residentType =
          typeIdx >= 0 ? (cols[typeIdx] ?? "").trim().toUpperCase() : "OWNER";
        const isPrimaryRaw =
          primaryIdx >= 0 ? (cols[primaryIdx] ?? "").trim().toLowerCase() : "false";

        if (!flatNumber || !fullName) {
          rowErrors.push(`Row ${i + 1}: flat_number and full_name are required.`);
          continue;
        }
        const flatId = flatByNumber.get(flatNumber.toLowerCase());
        if (!flatId) {
          rowErrors.push(`Row ${i + 1} (${fullName}): flat "${flatNumber}" was not found.`);
          continue;
        }

        const validType = ["OWNER", "TENANT"].includes(residentType) ? residentType : "OWNER";
        const isPrimary = ["true", "1", "yes", "y"].includes(isPrimaryRaw);

        try {
          await api.post("/residents", {
            flat_id: flatId,
            full_name: fullName,
            email: email || null,
            phone: phone || null,
            resident_type: validType,
            is_primary: isPrimary,
          });
          createdCount += 1;
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to add resident.";
          rowErrors.push(`Row ${i + 1} (${fullName}): ${msg}`);
        }
      }

      if (createdCount > 0) {
        onSaved();
      }
      if (rowErrors.length > 0) {
        if (createdCount > 0) setSummary(`Successfully imported ${createdCount} resident(s).`);
        setErrors(rowErrors);
      } else if (createdCount > 0) {
        onClose();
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
      title="Import residents from Excel / CSV"
      description="Download the sample template, fill in resident details with their flat numbers, and upload as a .csv file."
    >
      <form onSubmit={handleImport} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-sidebar)] px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-[var(--nf-text)]">
            <FileSpreadsheet className="size-4 text-[var(--nf-primary)]" aria-hidden />
            <span>Need an example format?</span>
          </div>
          <NFButton type="button" variant="secondary" size="sm" onClick={downloadSample}>
            <Download className="size-3.5" /> Download sample
          </NFButton>
        </div>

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
            <Upload className="size-4" /> Import residents
          </NFButton>
        </div>
      </form>
    </NFDialog>
  );
}
