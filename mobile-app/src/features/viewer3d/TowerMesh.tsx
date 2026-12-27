import type { ThreeEvent } from "@react-three/fiber/native";
import React, { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { getFlatColor, SLAB_THICKNESS } from "./constants";
import type { FlatUnitModel, FloorModel, TowerModel, ViewLevel } from "./types";

interface TowerMeshProps {
  tower: TowerModel;
  viewLevel: ViewLevel;
  isSelectedTower: boolean;
  selectedFloorId: string | null;
  selectedFlatId: string | null;
  isDark: boolean;
  onSelectTower: (tower: TowerModel) => void;
  onSelectFloor: (tower: TowerModel, floor: FloorModel) => void;
  onSelectFlat: (tower: TowerModel, floor: FloorModel, flat: FlatUnitModel) => void;
}

/**
 * Renders one realistic architectural apartment tower with:
 * - Double-height podium & glazed entrance lobby
 * - Concrete floor slabs with cantilevered overhangs
 * - InstancedMesh facade windows for mid-range mobile performance
 * - Roof parapet, elevator penthouse, water tank & solar array
 * - Interactive floor isolation & individually selectable 3D flat units
 */
export const TowerMesh = memo(function TowerMesh({
  tower,
  viewLevel,
  isSelectedTower,
  selectedFloorId,
  selectedFlatId,
  isDark,
  onSelectTower,
  onSelectFloor,
  onSelectFlat,
}: TowerMeshProps) {
  const windowsRef = useRef<THREE.InstancedMesh>(null);
  const solarRef = useRef<THREE.InstancedMesh>(null);

  const isDimmedTower =
    (viewLevel === "tower" || viewLevel === "floor" || viewLevel === "flat") &&
    !isSelectedTower;
  const isIsolatingFloor =
    isSelectedTower &&
    (viewLevel === "floor" || viewLevel === "flat") &&
    selectedFloorId !== null;

  // Build instanced window transforms across all floors of this tower
  const windowMatrices = useMemo(() => {
    const mats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const wCountX = Math.max(3, Math.floor(tower.width / 2.2));
    const wCountZ = Math.max(2, Math.floor(tower.depth / 2.3));

    for (const floor of tower.floors) {
      // Skip isolated floor's outer facade windows so units inside stay open
      if (isIsolatingFloor && floor.id === selectedFloorId) continue;
      if (isIsolatingFloor && floor.id !== selectedFloorId) continue;

      const wy = floor.yBase + floor.height * 0.54;
      // Front & Back facades
      for (let i = 0; i < wCountX; i += 1) {
        const wx = ((i + 0.5) / wCountX - 0.5) * (tower.width - 1.2);
        // Front (+Z)
        dummy.position.set(wx, wy, tower.depth * 0.5 + 0.03);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
        // Back (-Z)
        dummy.position.set(wx, wy, -tower.depth * 0.5 - 0.03);
        dummy.rotation.set(0, Math.PI, 0);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
      // Left & Right facades
      for (let j = 0; j < wCountZ; j += 1) {
        const wz = ((j + 0.5) / wCountZ - 0.5) * (tower.depth - 1.2);
        dummy.position.set(tower.width * 0.5 + 0.03, wy, wz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());

        dummy.position.set(-tower.width * 0.5 - 0.03, wy, wz);
        dummy.rotation.set(0, -Math.PI / 2, 0);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
    return mats;
  }, [tower, isIsolatingFloor, selectedFloorId]);

  const solarCount = 6;

  // Shared geometries & materials for this tower (disposed on unmount)
  const res = useMemo(() => {
    const winGeo = new THREE.PlaneGeometry(1.18, 1.35);
    const solarGeo = new THREE.BoxGeometry(1.5, 0.08, 2.2);
    const winMat = new THREE.MeshStandardMaterial({
      color: isDark ? "#38BDF8" : "#60A5FA",
      emissive: isDark ? "#0C4A6E" : "#1E3A8A",
      emissiveIntensity: isDark ? 0.45 : 0.12,
      roughness: 0.15,
      metalness: 0.72,
      transparent: isDimmedTower,
      opacity: isDimmedTower ? 0.25 : 0.9,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: "#1E293B",
      metalness: 0.75,
      roughness: 0.25,
      transparent: isDimmedTower || isIsolatingFloor,
      opacity: isDimmedTower ? 0.18 : isIsolatingFloor ? 0.08 : 1,
    });
    return { winGeo, solarGeo, winMat, solarMat };
  }, [isDark, isDimmedTower, isIsolatingFloor]);

  useEffect(() => {
    return () => {
      res.winGeo.dispose();
      res.solarGeo.dispose();
      res.winMat.dispose();
      res.solarMat.dispose();
    };
  }, [res]);

  useEffect(() => {
    if (!windowsRef.current || windowMatrices.length === 0) return;
    windowMatrices.forEach((m, idx) => windowsRef.current!.setMatrixAt(idx, m));
    windowsRef.current.instanceMatrix.needsUpdate = true;
  }, [windowMatrices]);

  useEffect(() => {
    if (!solarRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < solarCount; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      dummy.position.set(
        (col - 1) * 1.9 + tower.width * 0.12,
        tower.totalHeight + 0.55,
        (row - 0.5) * 2.5,
      );
      dummy.rotation.set(0.28, 0, 0);
      dummy.updateMatrix();
      solarRef.current.setMatrixAt(i, dummy.matrix);
    }
    solarRef.current.instanceMatrix.needsUpdate = true;
  }, [tower.totalHeight, tower.width]);

  const facadeColor = isDark ? "#334155" : "#F1F5F9";
  const slabColor = isDark ? "#1E293B" : "#CBD5E1";
  const podiumColor = isDark ? "#1F2937" : "#D6D3D1";
  const finColor = isSelectedTower ? tower.accentColor : isDark ? "#475569" : "#94A3B8";

  const handleTowerTap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectTower(tower);
  };

  return (
    <group position={[tower.x, 0, tower.z]}>
      {/* Selection highlight halo at tower base */}
      {isSelectedTower && viewLevel === "complex" ? (
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[tower.width + 1.8, 0.22, tower.depth + 1.8]} />
          <meshStandardMaterial
            color={tower.accentColor}
            emissive={tower.accentColor}
            emissiveIntensity={0.65}
            transparent
            opacity={0.7}
          />
        </mesh>
      ) : null}

      {/* Ground podium / lobby */}
      <mesh
        position={[0, tower.podiumHeight * 0.5, 0]}
        onClick={handleTowerTap}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[tower.width + 0.8, tower.podiumHeight, tower.depth + 0.8]} />
        <meshStandardMaterial
          color={podiumColor}
          roughness={0.72}
          transparent={isDimmedTower || isIsolatingFloor}
          opacity={isDimmedTower ? 0.18 : isIsolatingFloor ? 0.14 : 1}
        />
      </mesh>

      {/* Entrance canopy */}
      {!isIsolatingFloor ? (
        <group position={[0, 0, tower.depth * 0.5 + 0.8]}>
          <mesh position={[0, 2.2, 0.7]}>
            <boxGeometry args={[4.4, 0.22, 1.8]} />
            <meshStandardMaterial
              color={finColor}
              roughness={0.45}
              metalness={0.35}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.2 : 1}
            />
          </mesh>
          {/* Glazed lobby doors */}
          <mesh position={[0, 1.1, -0.35]}>
            <boxGeometry args={[3.4, 2.1, 0.12]} />
            <meshStandardMaterial
              color={isDark ? "#38BDF8" : "#93C5FD"}
              roughness={0.1}
              metalness={0.65}
              transparent
              opacity={isDimmedTower ? 0.12 : 0.75}
            />
          </mesh>
        </group>
      ) : null}

      {/* Corner vertical architectural fins */}
      {!isIsolatingFloor
        ? [
            [-tower.width * 0.5 - 0.12, -tower.depth * 0.5 - 0.12],
            [tower.width * 0.5 + 0.12, -tower.depth * 0.5 - 0.12],
            [-tower.width * 0.5 - 0.12, tower.depth * 0.5 + 0.12],
            [tower.width * 0.5 + 0.12, tower.depth * 0.5 + 0.12],
          ].map(([fx, fz], i) => (
            <mesh
              key={i}
              position={[fx, tower.podiumHeight + (tower.totalHeight - tower.podiumHeight) * 0.5, fz]}
            >
              <boxGeometry
                args={[0.42, tower.totalHeight - tower.podiumHeight + 0.6, 0.42]}
              />
              <meshStandardMaterial
                color={finColor}
                roughness={0.4}
                metalness={0.28}
                transparent={isDimmedTower}
                opacity={isDimmedTower ? 0.22 : 1}
              />
            </mesh>
          ))
        : null}

      {/* Floors */}
      {tower.floors.map((floor) => {
        const isThisSelectedFloor = isSelectedTower && selectedFloorId === floor.id;
        const shouldShowFlats = isThisSelectedFloor && (viewLevel === "floor" || viewLevel === "flat");
        const isGhostFloor = isIsolatingFloor && !isThisSelectedFloor;

        return (
          <group key={floor.id}>
            {/* Floor slab overhang */}
            <mesh
              position={[0, floor.yBase + SLAB_THICKNESS * 0.5, 0]}
              onClick={(e) => {
                e.stopPropagation();
                if (viewLevel === "complex") onSelectTower(tower);
                else onSelectFloor(tower, floor);
              }}
              receiveShadow
            >
              <boxGeometry
                args={[
                  floor.width + (isThisSelectedFloor ? 1.1 : 0.45),
                  SLAB_THICKNESS,
                  floor.depth + (isThisSelectedFloor ? 1.1 : 0.45),
                ]}
              />
              <meshStandardMaterial
                color={isThisSelectedFloor ? tower.accentColor : slabColor}
                emissive={isThisSelectedFloor ? tower.accentColor : "#000000"}
                emissiveIntensity={isThisSelectedFloor ? 0.28 : 0}
                roughness={0.6}
                transparent={isDimmedTower || isGhostFloor}
                opacity={isDimmedTower ? 0.14 : isGhostFloor ? 0.12 : 1}
              />
            </mesh>

            {/* Exterior floor mass (hidden when this floor is isolated so flat layout is exposed) */}
            {!shouldShowFlats ? (
              <mesh
                position={[0, floor.yBase + floor.height * 0.5, 0]}
                onClick={(e) => {
                  e.stopPropagation();
                  if (viewLevel === "complex") onSelectTower(tower);
                  else onSelectFloor(tower, floor);
                }}
              >
                <boxGeometry args={[floor.width, floor.height - SLAB_THICKNESS, floor.depth]} />
                <meshStandardMaterial
                  color={
                    isThisSelectedFloor && viewLevel === "tower"
                      ? tower.accentColor
                      : facadeColor
                  }
                  emissive={
                    isThisSelectedFloor && viewLevel === "tower"
                      ? tower.accentColor
                      : "#000000"
                  }
                  emissiveIntensity={isThisSelectedFloor && viewLevel === "tower" ? 0.35 : 0}
                  roughness={0.62}
                  transparent={isDimmedTower || isGhostFloor}
                  opacity={isDimmedTower ? 0.16 : isGhostFloor ? 0.08 : 1}
                />
              </mesh>
            ) : (
              /* Isolated Floor Interior Layout */
              <group position={[0, floor.yBase + SLAB_THICKNESS, 0]}>
                {/* Central corridor floor strip */}
                <mesh position={[0, 0.04, 0]}>
                  <boxGeometry args={[floor.width - 0.6, 0.08, 1.85]} />
                  <meshStandardMaterial
                    color={isDark ? "#334155" : "#E2E8F0"}
                    roughness={0.75}
                  />
                </mesh>
                {/* Lift / stair core */}
                <mesh position={[0, 0.72, 0]}>
                  <boxGeometry args={[1.6, 1.4, 1.45]} />
                  <meshStandardMaterial
                    color={isDark ? "#475569" : "#94A3B8"}
                    roughness={0.55}
                    metalness={0.18}
                  />
                </mesh>
                {/* Low glass perimeter balcony rail */}
                <mesh position={[0, 0.35, floor.depth * 0.5 + 0.12]}>
                  <boxGeometry args={[floor.width + 0.3, 0.55, 0.08]} />
                  <meshStandardMaterial
                    color={isDark ? "#38BDF8" : "#93C5FD"}
                    transparent
                    opacity={0.35}
                    roughness={0.15}
                  />
                </mesh>
                <mesh position={[0, 0.35, -floor.depth * 0.5 - 0.12]}>
                  <boxGeometry args={[floor.width + 0.3, 0.55, 0.08]} />
                  <meshStandardMaterial
                    color={isDark ? "#38BDF8" : "#93C5FD"}
                    transparent
                    opacity={0.35}
                    roughness={0.15}
                  />
                </mesh>

                {/* Individual selectable 3D Flat Units */}
                {floor.flats.map((flat) => {
                  const isSelectedFlat = selectedFlatId === flat.id;
                  const unitColor = getFlatColor(flat.occupancyStatus, isSelectedFlat);
                  const unitH = isSelectedFlat ? floor.height * 0.78 : floor.height * 0.62;
                  return (
                    <group key={flat.id} position={[flat.localX, unitH * 0.5, flat.localZ]}>
                      <mesh
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectFlat(tower, floor, flat);
                        }}
                      >
                        <boxGeometry args={[flat.width, unitH, flat.depth]} />
                        <meshStandardMaterial
                          color={unitColor}
                          emissive={isSelectedFlat ? unitColor : "#000000"}
                          emissiveIntensity={isSelectedFlat ? 0.55 : 0.06}
                          roughness={0.38}
                          metalness={0.12}
                        />
                      </mesh>
                      {/* Flat roof cap trim */}
                      <mesh position={[0, unitH * 0.5 + 0.04, 0]}>
                        <boxGeometry args={[flat.width + 0.06, 0.07, flat.depth + 0.06]} />
                        <meshStandardMaterial
                          color={isSelectedFlat ? "#FFFFFF" : isDark ? "#1E293B" : "#F8FAFC"}
                          roughness={0.5}
                        />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}

      {/* Instanced facade windows (hidden during floor isolation for clean interior inspection) */}
      {windowMatrices.length > 0 && !isIsolatingFloor ? (
        <instancedMesh
          key={`win-${windowMatrices.length}`}
          ref={windowsRef}
          args={[res.winGeo, res.winMat, windowMatrices.length]}
          frustumCulled={false}
        />
      ) : null}

      {/* Rooftop architectural crown */}
      {!isIsolatingFloor ? (
        <group>
          {/* Roof slab */}
          <mesh position={[0, tower.totalHeight + 0.16, 0]}>
            <boxGeometry args={[tower.width + 0.85, 0.36, tower.depth + 0.85]} />
            <meshStandardMaterial
              color={slabColor}
              roughness={0.62}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.16 : 1}
            />
          </mesh>
          {/* Parapet rim */}
          <mesh position={[0, tower.totalHeight + 0.62, tower.depth * 0.5 + 0.3]}>
            <boxGeometry args={[tower.width + 0.85, 0.65, 0.25]} />
            <meshStandardMaterial
              color={facadeColor}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.14 : 1}
            />
          </mesh>
          <mesh position={[0, tower.totalHeight + 0.62, -tower.depth * 0.5 - 0.3]}>
            <boxGeometry args={[tower.width + 0.85, 0.65, 0.25]} />
            <meshStandardMaterial
              color={facadeColor}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.14 : 1}
            />
          </mesh>
          {/* Elevator penthouse / stairhead */}
          <mesh position={[-tower.width * 0.22, tower.totalHeight + 1.35, -0.4]}>
            <boxGeometry args={[3.4, 2.1, 3.0]} />
            <meshStandardMaterial
              color={finColor}
              roughness={0.5}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.16 : 1}
            />
          </mesh>
          {/* Overhead water tank */}
          <mesh position={[-tower.width * 0.22, tower.totalHeight + 2.85, -0.4]}>
            <cylinderGeometry args={[0.95, 0.95, 1.0, 12]} />
            <meshStandardMaterial
              color={isDark ? "#64748B" : "#CBD5E1"}
              metalness={0.4}
              roughness={0.4}
              transparent={isDimmedTower}
              opacity={isDimmedTower ? 0.16 : 1}
            />
          </mesh>
        </group>
      ) : null}

      {/* Instanced rooftop solar panels */}
      <instancedMesh
        ref={solarRef}
        args={[res.solarGeo, res.solarMat, solarCount]}
        frustumCulled={false}
      />
    </group>
  );
});
