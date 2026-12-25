import { Download, FileSpreadsheet, Upload } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import { NFButton, NFField } from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";

const SAMPLE_CSV = [
  "slot_number,slot_type,level,is_covered,monthly_charge",
  "B1-01,FOUR_WHEELER,Basement 1,true,1500",
  "B1-02,TWO_WHEELER,Basement 1,true,500",
  "G-01,VISITOR,Ground,false,0",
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

export default function ParkingImportDialog({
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
    link.download = "sample-parking-slots.csv";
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
        setErrors(["The file must include a header row and at least one parking slot row."]);
        setBusy(false);
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const numIdx = headers.indexOf("slot_number");
      const typeIdx = headers.indexOf("slot_type");
      const levelIdx = headers.indexOf("level");
      const coveredIdx = headers.indexOf("is_covered");
      const chargeIdx = headers.indexOf("monthly_charge");

      if (numIdx === -1) {
        setErrors(["Required column missing: slot_number."]);
        setBusy(false);
        return;
      }

      const validTypes = ["FOUR_WHEELER", "TWO_WHEELER", "VISITOR", "HANDICAPPED"];
      const rowErrors: string[] = [];
      let createdCount = 0;

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseCsvLine(lines[i]);
        const slotNumber = (cols[numIdx] ?? "").trim();
        const rawType = typeIdx >= 0 ? (cols[typeIdx] ?? "").trim().toUpperCase() : "FOUR_WHEELER";
        const level = levelIdx >= 0 ? (cols[levelIdx] ?? "").trim() : "";
        const coveredRaw = coveredIdx >= 0 ? (cols[coveredIdx] ?? "").trim().toLowerCase() : "true";
        const chargeRaw = chargeIdx >= 0 ? (cols[chargeIdx] ?? "").trim() : "0";

        if (!slotNumber) {
          rowErrors.push(`Row ${i + 1}: slot_number is required.`);
          continue;
        }

        const slotType = validTypes.includes(rawType) ? rawType : "FOUR_WHEELER";
        const isCovered = ["true", "1", "yes", "y"].includes(coveredRaw);
        const monthlyCharge = chargeRaw ? Number(chargeRaw) : 0;

        try {
          await api.post("/parking/slots", {
            slot_number: slotNumber,
            slot_type: slotType,
            level: level || null,
            is_covered: isCovered,
            monthly_charge: Number.isFinite(monthlyCharge) ? monthlyCharge : 0,
          });
          createdCount += 1;
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to create slot.";
          rowErrors.push(`Slot ${slotNumber}: ${msg}`);
        }
      }

      if (createdCount > 0) {
        onSaved();
      }
      if (rowErrors.length > 0) {
        if (createdCount > 0) setSummary(`Imported ${createdCount} parking slot(s).`);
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
      title="Import parking slots (Excel / CSV)"
      description="Download the sample template, fill in your parking slots, and upload as a .csv file."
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
            <Upload className="size-4" /> Import slots
          </NFButton>
        </div>
      </form>
    </NFDialog>
  );
}
