import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import type { TowerModel } from "./types";

interface ComplexEnvironmentProps {
  towers: TowerModel[];
  siteRadius: number;
  isDark: boolean;
}

/**
 * Landscaped residential campus surrounding the towers.
 * Uses InstancedMesh for trees and garden lamps to minimize draw calls.
 */
export function ComplexEnvironment({ towers, siteRadius, isDark }: ComplexEnvironmentProps) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbRef = useRef<THREE.InstancedMesh>(null);

  const groundSize = Math.max(110, siteRadius * 2.8);
  const plazaSize = Math.max(36, siteRadius * 1.45);

  // Compute tree and lamp positions avoiding tower footprints
  const { treePositions, lampPositions } = useMemo(() => {
    const trees: { x: number; z: number; scale: number }[] = [];
    const lamps: { x: number; z: number }[] = [];

    const overlapsTower = (x: number, z: number, pad: number) =>
      towers.some(
        (t) =>
          Math.abs(x - t.x) < t.width * 0.5 + pad &&
          Math.abs(z - t.z) < t.depth * 0.5 + pad,
      );

    // Perimeter tree ring
    const ringR = plazaSize * 0.56;
    const count = 24;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const jitter = (i % 3) * 1.6;
      const x = Math.cos(a) * (ringR + jitter);
      const z = Math.sin(a) * (ringR + jitter);
      if (!overlapsTower(x, z, 4.2)) {
        trees.push({ x, z, scale: 0.85 + ((i * 37) % 10) * 0.05 });
      }
    }

    // Inner courtyard trees (skip center pool)
    const innerPts = [
      { x: 0, z: -7.5 },
      { x: 0, z: 7.5 },
      { x: -7.5, z: 0 },
      { x: 7.5, z: 0 },
      { x: -12, z: -12 },
      { x: 12, z: -12 },
      { x: -12, z: 12 },
      { x: 12, z: 12 },
    ];
    innerPts.forEach((p, idx) => {
      if (!overlapsTower(p.x, p.z, 3.8)) {
        trees.push({ x: p.x, z: p.z, scale: 0.8 + (idx % 3) * 0.14 });
      }
    });

    // Lamps along courtyard avenues
    const lampRing = plazaSize * 0.44;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * lampRing;
      const z = Math.sin(a) * lampRing;
      if (!overlapsTower(x, z, 3.2)) {
        lamps.push({ x, z });
      }
    }

    return { treePositions: trees, lampPositions: lamps };
  }, [towers, plazaSize]);

  // Geometries & materials with explicit disposal
  const resources = useMemo(() => {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.5, 6);
    const canopyGeo = new THREE.DodecahedronGeometry(1.15, 0);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.4, 6);
    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 8);

    const trunkMat = new THREE.MeshStandardMaterial({ color: "#6B4F3A", roughness: 0.9 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: isDark ? "#23533C" : "#3F8F5C",
      roughness: 0.85,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: isDark ? "#334155" : "#475569",
      metalness: 0.6,
      roughness: 0.4,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: "#FEF08A",
      emissive: "#FACC15",
      emissiveIntensity: isDark ? 1.8 : 0.6,
    });

    return { trunkGeo, canopyGeo, poleGeo, bulbGeo, trunkMat, canopyMat, poleMat, bulbMat };
  }, [isDark]);

  useEffect(() => {
    return () => {
      resources.trunkGeo.dispose();
      resources.canopyGeo.dispose();
      resources.poleGeo.dispose();
      resources.bulbGeo.dispose();
      resources.trunkMat.dispose();
      resources.canopyMat.dispose();
      resources.poleMat.dispose();
      resources.bulbMat.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (trunkRef.current && canopyRef.current) {
      treePositions.forEach((t, i) => {
        dummy.position.set(t.x, 0.75 * t.scale, t.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 2.05 * t.scale, t.z);
        dummy.scale.set(t.scale, t.scale * 1.1, t.scale);
        dummy.updateMatrix();
        canopyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampPoleRef.current && lampBulbRef.current) {
      lampPositions.forEach((l, i) => {
        dummy.position.set(l.x, 1.2, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPoleRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x, 2.48, l.z);
        dummy.updateMatrix();
        lampBulbRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampPoleRef.current.instanceMatrix.needsUpdate = true;
      lampBulbRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [treePositions, lampPositions]);

  const lawnColor = isDark ? "#13231C" : "#B8D9B5";
  const plazaColor = isDark ? "#1F2937" : "#E5E7EB";
  const roadColor = isDark ? "#0F172A" : "#475569";
  const poolColor = isDark ? "#0284C7" : "#38BDF8";

  return (
    <group>
      {/* Surrounding lawn terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <planeGeometry args={[groundSize, groundSize]} />
        <meshStandardMaterial color={lawnColor} roughness={0.95} />
      </mesh>

      {/* Perimeter road loop */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <ringGeometry args={[plazaSize * 0.5, plazaSize * 0.58, 4]} />
        <meshStandardMaterial color={roadColor} roughness={0.85} />
      </mesh>

      {/* Main paved society podium deck */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[plazaSize, 0.16, plazaSize]} />
        <meshStandardMaterial color={plazaColor} roughness={0.82} />
      </mesh>

      {/* Central courtyard walkway cross */}
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[plazaSize * 0.88, 0.05, 3.2]} />
        <meshStandardMaterial color={isDark ? "#293548" : "#CBD5E1"} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[3.2, 0.05, plazaSize * 0.88]} />
        <meshStandardMaterial color={isDark ? "#293548" : "#CBD5E1"} roughness={0.78} />
      </mesh>

      {/* Central decorative reflecting pool */}
      <group position={[0, 0.08, 0]}>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[6.4, 0.16, 4.4]} />
          <meshStandardMaterial color={isDark ? "#334155" : "#F8FAFC"} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.13, 0]}>
          <boxGeometry args={[5.7, 0.04, 3.7]} />
          <meshStandardMaterial
            color={poolColor}
            roughness={0.12}
            metalness={0.35}
            transparent
            opacity={0.88}
          />
        </mesh>
      </group>

      {/* Instanced trees */}
      {treePositions.length > 0 ? (
        <>
          <instancedMesh
            key={`trunks-${treePositions.length}`}
            ref={trunkRef}
            args={[resources.trunkGeo, resources.trunkMat, treePositions.length]}
            frustumCulled={false}
          />
          <instancedMesh
            key={`canopy-${treePositions.length}`}
            ref={canopyRef}
            args={[resources.canopyGeo, resources.canopyMat, treePositions.length]}
            frustumCulled={false}
          />
        </>
      ) : null}

      {/* Instanced courtyard lamps */}
      {lampPositions.length > 0 ? (
        <>
          <instancedMesh
            key={`poles-${lampPositions.length}`}
            ref={lampPoleRef}
            args={[resources.poleGeo, resources.poleMat, lampPositions.length]}
            frustumCulled={false}
          />
          <instancedMesh
            key={`bulbs-${lampPositions.length}`}
            ref={lampBulbRef}
            args={[resources.bulbGeo, resources.bulbMat, lampPositions.length]}
            frustumCulled={false}
          />
        </>
      ) : null}
    </group>
  );
}
