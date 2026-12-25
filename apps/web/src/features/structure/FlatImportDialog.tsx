import { Download, FileSpreadsheet, Upload } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFField,
  NFSelect,
} from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import type { Building, Flat, Floor } from "@/types";

const SAMPLE_CSV = [
  "flat_number,floor_name,flat_type,area_sqft,carpet_area_sqft,occupancy_status",
  "A-101,Floor 1,2BHK,1150,920,VACANT",
  "A-102,Floor 1,3BHK,1450,1180,OWNER_OCCUPIED",
  "A-201,Floor 2,1RK,520,410,RENTED",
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

export default function FlatImportDialog({
  open,
  buildings,
  onClose,
  onSaved,
}: {
  open: boolean;
  buildings: Building[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [buildingId, setBuildingId] = React.useState("");
  const [floors, setFloors] = React.useState<Floor[]>([]);
  const [floorId, setFloorId] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [summary, setSummary] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setErrors([]);
    setSummary(null);
    setFile(null);
    if (!buildingId && buildings.length > 0) {
      setBuildingId(buildings[0].id);
    }
  }, [open, buildings, buildingId]);

  React.useEffect(() => {
    if (!open || !buildingId) {
      setFloors([]);
      setFloorId("");
      return;
    }
    api
      .get<Floor[]>("/floors", { building_id: buildingId })
      .then((list) => {
        setFloors(list);
        setFloorId(list[0]?.id ?? "");
      })
      .catch(() => {
        setFloors([]);
        setFloorId("");
      });
  }, [open, buildingId]);

  function downloadSample() {
    const header = "flat_number,Floor,flat_type,area_sqft,carpet_area_sqft,occupancy_status";
    const sampleFloors = floors.length > 0 ? floors : [
      { id: "1", number: 1, name: "Floor 1" } as Floor,
      { id: "2", number: 2, name: "Floor 2" } as Floor,
      { id: "3", number: 3, name: "Floor 3" } as Floor,
    ];
    const rows = sampleFloors.flatMap((fl) => {
      const label = fl.name || `Floor ${fl.number}`;
      const base = fl.number * 100;
      return [
        `A-${base + 1},${label},2BHK,1150,920,VACANT`,
        `A-${base + 2},${label},3BHK,1450,1180,OWNER_OCCUPIED`,
      ];
    });
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample-flats-import.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    setSummary(null);

    if (!buildingId) {
      setErrors(["Select a building before importing."]);
      return;
    }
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
        setErrors(["The file must include a header row and at least one flat row."]);
        setBusy(false);
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const numIdx = headers.indexOf("flat_number");
      const floorIdx =
        headers.indexOf("floor") >= 0
          ? headers.indexOf("floor")
          : headers.indexOf("floor_name");
      const typeIdx = headers.indexOf("flat_type");
      const areaIdx = headers.indexOf("area_sqft");
      const carpetIdx = headers.indexOf("carpet_area_sqft");
      const occIdx = headers.indexOf("occupancy_status");

      if (numIdx === -1 || areaIdx === -1 || floorIdx === -1) {
        setErrors(["Required columns missing: flat_number, Floor, and area_sqft."]);
        setBusy(false);
        return;
      }

      // Build lookup map from human-readable floor labels -> floor_id
      const floorByLabel = new Map<string, string>();
      for (const fl of floors) {
        if (fl.name) floorByLabel.set(fl.name.trim().toLowerCase(), fl.id);
        floorByLabel.set(`floor ${fl.number}`, fl.id);
        floorByLabel.set(String(fl.number), fl.id);
      }

      if (numIdx === -1 || areaIdx === -1) {
        setErrors(["Required columns missing: flat_number and area_sqft."]);
        setBusy(false);
        return;
      }

      // Fetch existing flats for this building to reject duplicates without updating them.
      const existingNumbers = new Set<string>();
      let p = 1;
      while (true) {
        const existingPage = await api.get<Page<Flat>>("/flats", {
          page: p,
          limit: 100,
          building_id: buildingId,
        });
        existingPage.items.forEach((f) =>
          existingNumbers.add(f.flat_number.trim().toLowerCase()),
        );
        if (p >= existingPage.pages || existingPage.items.length === 0) break;
        p += 1;
      }

      const rowErrors: string[] = [];
      let createdCount = 0;

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseCsvLine(lines[i]);
        const flatNumber = (cols[numIdx] ?? "").trim();
        const floorLabel = floorIdx >= 0 ? (cols[floorIdx] ?? "").trim() : "";
        const areaRaw = (cols[areaIdx] ?? "").trim();
        const flatType = typeIdx >= 0 ? (cols[typeIdx] ?? "").trim() : "";
        const carpetRaw = carpetIdx >= 0 ? (cols[carpetIdx] ?? "").trim() : "";
        const occupancy = occIdx >= 0 ? (cols[occIdx] ?? "").trim().toUpperCase() : "VACANT";

        if (!flatNumber) {
          rowErrors.push(`Row ${i + 1}: flat_number is required.`);
          continue;
        }
        if (!floorLabel) {
          rowErrors.push(`Row ${i + 1} (${flatNumber}): Floor column is required.`);
          continue;
        }
        const resolvedFloorId = floorByLabel.get(floorLabel.toLowerCase());
        if (!resolvedFloorId) {
          rowErrors.push(
            `Row ${i + 1} (${flatNumber}): floor "${floorLabel}" was not found in the selected building.`,
          );
          continue;
        }
        if (existingNumbers.has(flatNumber.toLowerCase())) {
          rowErrors.push(
            `Flat ${flatNumber} is already available (already added). You cannot add it back again. Please remove it and add it back.`,
          );
          continue;
        }
        const area = Number(areaRaw);
        if (!Number.isFinite(area) || area <= 0) {
          rowErrors.push(`Row ${i + 1} (${flatNumber}): enter a valid positive area_sqft.`);
          continue;
        }

        const validOccupancy = ["VACANT", "OWNER_OCCUPIED", "RENTED"].includes(occupancy)
          ? occupancy
          : "VACANT";

        try {
          await api.post("/flats", {
            floor_id: resolvedFloorId,
            flat_number: flatNumber,
            flat_type: flatType || null,
            area_sqft: area,
            carpet_area_sqft: carpetRaw ? Number(carpetRaw) : null,
            occupancy_status: validOccupancy,
          });
          existingNumbers.add(flatNumber.toLowerCase());
          createdCount += 1;
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to create flat.";
          rowErrors.push(`Flat ${flatNumber}: ${msg}`);
        }
      }

      if (createdCount > 0) {
        onSaved();
      }
      if (rowErrors.length > 0) {
        if (createdCount > 0) setSummary(`Successfully imported ${createdCount} flat(s).`);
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
      title="Import flats from Excel / CSV"
      description="Download the sample template, fill in your flats, and upload it as a .csv file. Existing flat numbers will not be updated."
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

        <NFField label="Building" required>
          <NFSelect value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NFSelect>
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
          <NFButton type="submit" loading={busy} disabled={!file || !buildingId}>
            <Upload className="size-4" /> Import flats
          </NFButton>
        </div>
      </form>
    </NFDialog>
  );
}
