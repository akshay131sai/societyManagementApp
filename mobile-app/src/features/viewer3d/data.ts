import { api } from "../../services/api";
import type { Block, Building, Flat, Floor, Page } from "../../types";
import { FLOOR_HEIGHT, PODIUM_HEIGHT, TOWER_ACCENTS } from "./constants";
import type {
  AmenityItem,
  ComplexDataModel,
  FlatDetailApiResponse,
  FlatUnitModel,
  FloorModel,
  ParkingSlotItem,
  TowerModel,
} from "./types";

interface FlatApiRow extends Flat {
  floor_number?: number | null;
  floor_name?: string | null;
  block_name?: string | null;
  building_name?: string | null;
  notes?: string | null;
  resident_count?: number;
}

async function fetchAllFlats(): Promise<FlatApiRow[]> {
  const all: FlatApiRow[] = [];
  let page = 1;
  const limit = 100;
  // Cap safety loop to 25 pages (2,500 flats)
  while (page <= 25) {
    const res = await api.get<Page<FlatApiRow>>("/flats", { page, limit });
    const items = Array.isArray(res) ? res : res?.items ?? [];
    all.push(...items);
    const totalPages =
      !Array.isArray(res) && res?.pages
        ? res.pages
        : !Array.isArray(res) && res?.total
          ? Math.ceil(res.total / limit)
          : 1;
    if (page >= totalPages || items.length === 0) break;
    page += 1;
  }
  return all;
}

async function fetchAllParking(): Promise<ParkingSlotItem[]> {
  try {
    const all: ParkingSlotItem[] = [];
    let page = 1;
    while (page <= 10) {
      const res = await api.get<Page<ParkingSlotItem>>("/parking/slots", {
        page,
        limit: 100,
      });
      const items = res?.items ?? [];
      all.push(...items);
      const totalPages = res?.pages ?? 1;
      if (page >= totalPages || items.length === 0) break;
      page += 1;
    }
    return all;
  } catch {
    return [];
  }
}

async function fetchAmenities(): Promise<AmenityItem[]> {
  try {
    const res = await api.get<Page<AmenityItem>>("/amenities", { page: 1, limit: 100 });
    return Array.isArray(res) ? res : res?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchFlatDetail(flatId: string): Promise<FlatDetailApiResponse | null> {
  try {
    return await api.get<FlatDetailApiResponse>(`/flats/${flatId}`);
  } catch {
    return null;
  }
}

function layoutFlatsOnFloor(
  flats: FlatApiRow[],
  building: Building,
  blockMap: Map<string, Block>,
  floor: Floor,
  towerX: number,
  towerZ: number,
  yBase: number,
): { units: FlatUnitModel[]; plateWidth: number; plateDepth: number } {
  const sorted = [...flats].sort((a, b) =>
    a.flat_number.localeCompare(b.flat_number, undefined, { numeric: true }),
  );
  const count = sorted.length;

  // Empty floor plate still gets a realistic footprint
  if (count === 0) {
    return { units: [], plateWidth: 11, plateDepth: 9 };
  }

  // Compute proportional unit sizes from real area_sqft (clamped for visual legibility)
  const areas = sorted.map((f) => Math.max(300, Number(f.area_sqft) || 1000));
  const avgArea = areas.reduce((s, a) => s + a, 0) / areas.length;

  // Arrange around a central elevator/corridor spine in two rows (double-loaded corridor)
  const cols = count <= 2 ? count : Math.ceil(count / 2);
  const rows = count <= 2 ? 1 : 2;
  const corridorGap = rows === 2 ? 1.9 : 0;
  const unitGap = 0.28;
  const baseUnitW = 3.2;
  const baseUnitD = 3.3;

  const rowWidths: number[] = [];
  const rowItems: { flat: FlatApiRow; w: number; d: number; area: number }[][] = [];

  for (let r = 0; r < rows; r += 1) {
    const slice = sorted.slice(r * cols, (r + 1) * cols);
    const items = slice.map((flat, idx) => {
      const area = areas[r * cols + idx];
      const scale = Math.max(0.85, Math.min(1.28, Math.sqrt(area / avgArea)));
      return {
        flat,
        area,
        w: baseUnitW * scale,
        d: baseUnitD * (0.94 + (scale - 1) * 0.45),
      };
    });
    const totalW =
      items.reduce((s, it) => s + it.w, 0) + Math.max(0, items.length - 1) * unitGap;
    rowWidths.push(totalW);
    rowItems.push(items);
  }

  const maxRowW = Math.max(...rowWidths, 8.8);
  const plateWidth = maxRowW + 1.4;
  const maxRowD = Math.max(
    ...rowItems.map((items) => Math.max(...items.map((i) => i.d), 2.8)),
    3.0,
  );
  const plateDepth =
    rows === 2 ? maxRowD * 2 + corridorGap + 1.3 : Math.max(7.2, maxRowD + 2.4);

  const units: FlatUnitModel[] = [];
  const floorLabel =
    floor.display_name ||
    floor.name ||
    (floor.number === 0
      ? "Ground Floor"
      : floor.number < 0
        ? `Basement ${Math.abs(floor.number)}`
        : `Floor ${floor.number}`);

  rowItems.forEach((items, r) => {
    const rowW = rowWidths[r];
    let cursorX = -rowW / 2;
    const zSign = rows === 1 ? 0 : r === 0 ? -1 : 1;

    items.forEach(({ flat, w, d, area }) => {
      const localX = cursorX + w / 2;
      const localZ =
        rows === 1 ? 0 : zSign * (corridorGap / 2 + d / 2);
      cursorX += w + unitGap;

      const blk = flat.block_id ? blockMap.get(flat.block_id) : undefined;
      const carpetRaw =
        flat.carpet_area_sqft !== null && flat.carpet_area_sqft !== undefined
          ? Number(flat.carpet_area_sqft)
          : null;

      units.push({
        id: flat.id,
        flatNumber: flat.flat_number,
        flatType: flat.flat_type ?? null,
        areaSqft: area,
        carpetAreaSqft: carpetRaw && !Number.isNaN(carpetRaw) ? carpetRaw : null,
        occupancyStatus: flat.occupancy_status,
        baseMaintenanceOverride: flat.base_maintenance_override ?? null,
        notes: flat.notes ?? null,
        residentCount: flat.resident_count ?? 0,
        floorId: floor.id,
        floorNumber: floor.number,
        floorName: floorLabel,
        blockId: flat.block_id ?? null,
        blockName: flat.block_name ?? blk?.name ?? null,
        buildingId: building.id,
        buildingName: building.name,
        localX,
        localZ,
        width: w,
        depth: d,
        worldX: towerX + localX,
        worldY: yBase + FLOOR_HEIGHT * 0.5,
        worldZ: towerZ + localZ,
      });
    });
  });

  return { units, plateWidth, plateDepth };
}

export async function loadComplex3DData(): Promise<ComplexDataModel> {
  const [buildingsRaw, blocksRaw, floorsRaw, flats, parking, amenities] = await Promise.all([
    api.get<Building[]>("/buildings").catch(() => [] as Building[]),
    api.get<Block[]>("/blocks").catch(() => [] as Block[]),
    api.get<Floor[]>("/floors").catch(() => [] as Floor[]),
    fetchAllFlats(),
    fetchAllParking(),
    fetchAmenities(),
  ]);

  // Build fallback buildings / blocks / floors from flat rows when the user's role
  // lacks block.read or floor.read (FlatRead already carries all parent IDs & names).
  const derivedBuildings = new Map<string, Building>();
  const derivedBlocks = new Map<string, Block>();
  const derivedFloors = new Map<string, Floor>();

  for (const f of flats) {
    if (f.building_id && !derivedBuildings.has(f.building_id)) {
      derivedBuildings.set(f.building_id, {
        id: f.building_id,
        name: f.building_name ?? "Building",
        code: (f.building_name ?? "B").replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "B",
        is_active: true,
      });
    }
    if (f.block_id && f.building_id && !derivedBlocks.has(f.block_id)) {
      derivedBlocks.set(f.block_id, {
        id: f.block_id,
        building_id: f.building_id,
        name: f.block_name ?? "Main",
        code: (f.block_name ?? "M").replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "M",
        is_active: true,
      });
    }
    if (f.floor_id && f.block_id && !derivedFloors.has(f.floor_id)) {
      const fNum =
        typeof f.floor_number === "number"
          ? f.floor_number
          : (() => {
              // Extract leading floor number from flat number (e.g. "B-101" -> 1, "1204" -> 12)
              const m = f.flat_number.match(/(\d+)$/);
              if (!m) return 0;
              const digits = m[1];
              if (digits.length >= 3) return parseInt(digits.slice(0, -2), 10) || 0;
              return 0;
            })();
      derivedFloors.set(f.floor_id, {
        id: f.floor_id,
        block_id: f.block_id,
        number: fNum,
        name: f.floor_name ?? null,
        display_name:
          f.floor_name ??
          (fNum === 0 ? "Ground Floor" : fNum < 0 ? `Basement ${Math.abs(fNum)}` : `Floor ${fNum}`),
      });
    }
  }

  const buildings =
    buildingsRaw && buildingsRaw.length > 0 ? buildingsRaw : Array.from(derivedBuildings.values());
  const blocks = blocksRaw && blocksRaw.length > 0 ? blocksRaw : Array.from(derivedBlocks.values());
  const floors = floorsRaw && floorsRaw.length > 0 ? floorsRaw : Array.from(derivedFloors.values());

  const activeBuildings = (buildings ?? []).filter((b) => b.is_active !== false);
  const blockMap = new Map((blocks ?? []).map((b) => [b.id, b]));
  const flatsById = new Map<string, FlatUnitModel>();

  // Group flats by floor_id
  const flatsByFloor = new Map<string, FlatApiRow[]>();
  for (const f of flats) {
    const list = flatsByFloor.get(f.floor_id) ?? [];
    list.push(f);
    flatsByFloor.set(f.floor_id, list);
  }

  // Group blocks by building_id
  const blocksByBuilding = new Map<string, Block[]>();
  for (const blk of blocks ?? []) {
    const list = blocksByBuilding.get(blk.building_id) ?? [];
    list.push(blk);
    blocksByBuilding.set(blk.building_id, list);
  }

  // Group floors by building_id via block_id
  const floorsByBuilding = new Map<string, Floor[]>();
  for (const fl of floors ?? []) {
    const blk = blockMap.get(fl.block_id);
    if (!blk) continue;
    const list = floorsByBuilding.get(blk.building_id) ?? [];
    list.push(fl);
    floorsByBuilding.set(blk.building_id, list);
  }

  // Place towers in a balanced architectural courtyard grid
  const n = Math.max(1, activeBuildings.length);
  const cols = n <= 2 ? n : Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const spacingX = 24;
  const spacingZ = 22;

  const towers: TowerModel[] = activeBuildings.map((b, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const towerX = (col - (cols - 1) / 2) * spacingX;
    const towerZ = (row - (rows - 1) / 2) * spacingZ;

    // Deduplicate floors by floor number (merging multi-block towers cleanly)
    const bFloorsRaw = [...(floorsByBuilding.get(b.id) ?? [])].sort(
      (a, c) => a.number - c.number,
    );
    const byFloorNum = new Map<number, { floor: Floor; flats: FlatApiRow[] }>();
    for (const fl of bFloorsRaw) {
      const existing = byFloorNum.get(fl.number);
      const flFlats = flatsByFloor.get(fl.id) ?? [];
      if (existing) {
        existing.flats.push(...flFlats);
      } else {
        byFloorNum.set(fl.number, { floor: fl, flats: [...flFlats] });
      }
    }

    const groupedEntries = Array.from(byFloorNum.entries()).sort((a, c) => a[0] - c[0]);
    let maxW = 11.5;
    let maxD = 9.5;
    let vacantCount = 0;
    let rentedCount = 0;
    let occupiedCount = 0;

    // Filter out basement floors for above-ground stacking offset (keep them low above base)
    const floorModels: FloorModel[] = groupedEntries.map(([, entry], stackIdx) => {
      const yBase = PODIUM_HEIGHT + stackIdx * FLOOR_HEIGHT;
      const { units, plateWidth, plateDepth } = layoutFlatsOnFloor(
        entry.flats,
        b,
        blockMap,
        entry.floor,
        towerX,
        towerZ,
        yBase,
      );
      maxW = Math.max(maxW, plateWidth);
      maxD = Math.max(maxD, plateDepth);

      for (const u of units) {
        flatsById.set(u.id, u);
        if (u.occupancyStatus === "VACANT") vacantCount += 1;
        else if (u.occupancyStatus === "RENTED") rentedCount += 1;
        else if (u.occupancyStatus === "OWNER_OCCUPIED") occupiedCount += 1;
      }

      const blk = blockMap.get(entry.floor.block_id);
      const displayName =
        entry.floor.display_name ||
        entry.floor.name ||
        (entry.floor.number === 0
          ? "Ground Floor"
          : entry.floor.number < 0
            ? `Basement ${Math.abs(entry.floor.number)}`
            : `Floor ${entry.floor.number}`);

      return {
        id: entry.floor.id,
        number: entry.floor.number,
        displayName,
        blockId: entry.floor.block_id,
        blockName: blk?.name ?? null,
        buildingId: b.id,
        yBase,
        height: FLOOR_HEIGHT,
        flats: units,
        width: plateWidth,
        depth: plateDepth,
      };
    });

    // Ensure consistent slab widths for cohesive tower architecture
    for (const fm of floorModels) {
      fm.width = maxW;
      fm.depth = maxD;
    }

    const totalHeight = PODIUM_HEIGHT + Math.max(1, floorModels.length) * FLOOR_HEIGHT;
    const totalFlatsInTower = floorModels.reduce((s, fl) => s + fl.flats.length, 0);

    return {
      id: b.id,
      name: b.name,
      code: b.code ?? b.name.slice(0, 4).toUpperCase(),
      description: b.description ?? null,
      totalFloorsReported: b.total_floors ?? floorModels.length,
      flatCount: totalFlatsInTower,
      blockCount: (blocksByBuilding.get(b.id) ?? []).length,
      x: towerX,
      z: towerZ,
      rotationY: 0,
      width: maxW,
      depth: maxD,
      podiumHeight: PODIUM_HEIGHT,
      totalHeight,
      floors: floorModels,
      vacantCount,
      rentedCount,
      occupiedCount,
      accentColor: TOWER_ACCENTS[idx % TOWER_ACCENTS.length],
    };
  });

  // Index parking slots by flat_id and flat_number
  const parkingByFlatId = new Map<string, ParkingSlotItem[]>();
  const parkingByFlatNumber = new Map<string, ParkingSlotItem[]>();
  for (const slot of parking) {
    if (slot.flat_id) {
      const list = parkingByFlatId.get(slot.flat_id) ?? [];
      list.push(slot);
      parkingByFlatId.set(slot.flat_id, list);
    }
    if (slot.flat_number) {
      const key = slot.flat_number.trim().toLowerCase();
      const list = parkingByFlatNumber.get(key) ?? [];
      list.push(slot);
      parkingByFlatNumber.set(key, list);
    }
  }

  const maxSpan = Math.max(
    cols * spacingX,
    rows * spacingZ,
    towers.reduce((m, t) => Math.max(m, Math.abs(t.x) + t.width, Math.abs(t.z) + t.depth), 26),
  );

  return {
    towers,
    flatsById,
    parkingByFlatId,
    parkingByFlatNumber,
    amenities,
    siteRadius: Math.max(38, maxSpan * 0.85),
    totalFlats: flatsById.size,
  };
}
