import type { CameraPose, ComplexDataModel, FlatUnitModel, FloorModel, TowerModel } from "./types";

export function getComplexPose(data: ComplexDataModel | null): CameraPose {
  if (!data || data.towers.length === 0) {
    return {
      position: { x: 40, y: 28, z: 42 },
      target: { x: 0, y: 6, z: 0 },
    };
  }
  const maxH = data.towers.reduce((m, t) => Math.max(m, t.totalHeight), 12);
  const dist = Math.max(38, data.siteRadius * 1.18, maxH * 1.75);
  return {
    position: {
      x: dist * 0.72,
      y: Math.max(22, maxH * 1.05 + dist * 0.25),
      z: dist * 0.82,
    },
    target: { x: 0, y: Math.max(5, maxH * 0.36), z: 0 },
  };
}

export function getTowerPose(tower: TowerModel): CameraPose {
  const footprint = Math.max(tower.width, tower.depth);
  const dist = Math.max(22, tower.totalHeight * 1.25, footprint * 1.9);
  const midY = tower.totalHeight * 0.5;
  return {
    position: {
      x: tower.x + dist * 0.68,
      y: midY + dist * 0.32,
      z: tower.z + dist * 0.76,
    },
    target: { x: tower.x, y: midY, z: tower.z },
  };
}

export function getFloorPose(tower: TowerModel, floor: FloorModel): CameraPose {
  const floorY = floor.yBase + floor.height * 0.5;
  const span = Math.max(floor.width, floor.depth);
  const dist = Math.max(15, span * 1.25);
  return {
    position: {
      x: tower.x + dist * 0.58,
      y: floorY + dist * 0.72,
      z: tower.z + dist * 0.66,
    },
    target: { x: tower.x, y: floorY, z: tower.z },
  };
}

export function getFlatPose(tower: TowerModel, floor: FloorModel, flat: FlatUnitModel): CameraPose {
  const y = floor.yBase + floor.height * 0.55;
  const dist = Math.max(8.5, Math.max(flat.width, flat.depth) * 2.4);
  const offsetX = flat.localX >= 0 ? 1 : -1;
  const offsetZ = flat.localZ >= 0 ? 1 : -1;
  return {
    position: {
      x: flat.worldX + offsetX * dist * 0.55,
      y: y + dist * 0.62,
      z: flat.worldZ + offsetZ * dist * 0.68,
    },
    target: {
      x: flat.worldX,
      y: y - 0.1,
      z: flat.worldZ,
    },
  };
}
