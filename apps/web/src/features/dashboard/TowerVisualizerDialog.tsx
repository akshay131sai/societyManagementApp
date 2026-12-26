import * as Dialog from "@radix-ui/react-dialog";
import { Building2, DoorOpen, Layers, Mail, Phone, Users, X } from "lucide-react";
import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { NFStatusBadge } from "@/components/nestflow/primitives";
import { api, type Page } from "@/services/api";
import type { Building, Flat, Floor, Resident } from "@/types";
import { formatNumber, formatPhone } from "@/utils/format";

interface FloorMeshMeta {
  buildingId: string;
  floorId: string;
  floorNumber: number;
}

export default function TowerVisualizerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mountRef = React.useRef<HTMLDivElement | null>(null);
  const [buildings, setBuildings] = React.useState<Building[]>([]);
  const [floors, setFloors] = React.useState<Floor[]>([]);
  const [flats, setFlats] = React.useState<Flat[]>([]);
  const [loading, setLoading] = React.useState(false);

  const [selectedBuildingId, setSelectedBuildingId] = React.useState<string>("");
  const [selectedFloorId, setSelectedFloorId] = React.useState<string>("");
  const [selectedFlatId, setSelectedFlatId] = React.useState<string>("");
  const [flatResidents, setFlatResidents] = React.useState<Resident[]>([]);
  const [loadingResidents, setLoadingResidents] = React.useState(false);

  // Load residents for the selected flat
  React.useEffect(() => {
    if (!open || !selectedFlatId) {
      setFlatResidents([]);
      return;
    }
    let cancelled = false;
    setLoadingResidents(true);
    api
      .get<Page<Resident>>("/residents", { page: 1, limit: 100, flat_id: selectedFlatId })
      .then((res) => {
        if (!cancelled) setFlatResidents(res.items);
      })
      .catch(() => {
        if (!cancelled) setFlatResidents([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingResidents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedFlatId]);

  // Load society structure data when modal opens
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const bList = await api.get<Building[]>("/buildings");
        const allFlats: Flat[] = [];
        let p = 1;
        while (true) {
          const res = await api.get<Page<Flat>>("/flats", { page: p, limit: 100 });
          allFlats.push(...res.items);
          if (p >= res.pages || res.items.length === 0) break;
          p += 1;
        }

        const allFloors: Floor[] = [];
        for (const b of bList) {
          try {
            const fl = await api.get<Floor[]>("/floors", { building_id: b.id });
            allFloors.push(...fl);
          } catch {
            /* ignore */
          }
        }

        if (cancelled) return;
        setBuildings(bList);
        setFloors(allFloors);
        setFlats(allFlats);

        if (bList.length > 0 && !selectedBuildingId) {
          setSelectedBuildingId(bList[0].id);
        }
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, selectedBuildingId]);

  const buildingFloors = React.useMemo(
    () =>
      floors
        .filter((f) => {
          if (!selectedBuildingId) return true;
          return (
            f.building_id === selectedBuildingId ||
            flats.some((fl) => fl.floor_id === f.id && fl.building_id === selectedBuildingId)
          );
        })
        .sort((a, b) => a.number - b.number),
    [floors, flats, selectedBuildingId],
  );

  // Auto-select first floor when building changes
  React.useEffect(() => {
    if (buildingFloors.length === 0) {
      setSelectedFloorId("");
      return;
    }
    if (!buildingFloors.some((f) => f.id === selectedFloorId)) {
      setSelectedFloorId(buildingFloors[0].id);
    }
  }, [buildingFloors, selectedFloorId]);

  const floorFlats = React.useMemo(
    () => flats.filter((f) => f.floor_id === selectedFloorId),
    [flats, selectedFloorId],
  );

  // Auto-select first flat when floor changes
  React.useEffect(() => {
    if (floorFlats.length === 0) {
      setSelectedFlatId("");
      return;
    }
    if (!floorFlats.some((f) => f.id === selectedFlatId)) {
      setSelectedFlatId(floorFlats[0].id);
    }
  }, [floorFlats, selectedFlatId]);

  const selectedFlat = flats.find((f) => f.id === selectedFlatId) ?? null;

  // Build Three.js Space-Base 3D Scene
  React.useEffect(() => {
    if (!open || !mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#050816");
    scene.fog = new THREE.FogExp2("#050816", 0.015);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 300);
    camera.position.set(18, 16, 26);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 8;
    controls.maxDistance = 65;

    // Lighting
    scene.add(new THREE.AmbientLight(0x88aaff, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(20, 35, 25);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x38bdf8, 1.5, 80);
    rimLight.position.set(-15, 18, -15);
    scene.add(rimLight);

    // Space-base grid & orbital ring
    const grid = new THREE.GridHelper(60, 30, 0x1a73e8, 0x1e293b);
    scene.add(grid);

    const ringGeo = new THREE.RingGeometry(18, 18.4, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // Starfield
    const starCount = 700;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPositions[i * 3] = (Math.random() - 0.5) * 180;
      starPositions[i * 3 + 1] = Math.random() * 80 + 4;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.35, transparent: true, opacity: 0.85 }),
    );
    scene.add(stars);

    // Render towers
    const clickableMeshes: THREE.Mesh[] = [];
    const towerCount = Math.max(buildings.length, 1);
    const spacing = 8.5;
    const startX = -((towerCount - 1) * spacing) / 2;

    const towerList =
      buildings.length > 0
        ? buildings
        : ([{ id: "demo", name: "Tower A" }] as Building[]);

    towerList.forEach((b, bIdx) => {
      const tx = startX + bIdx * spacing;

      // Base pad under each tower
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.3, 5.6),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.6,
          roughness: 0.3,
        }),
      );
      pad.position.set(tx, 0.15, 0);
      scene.add(pad);

      const bFloors = floors
        .filter(
          (f) =>
            f.building_id === b.id ||
            flats.some((fl) => fl.floor_id === f.id && fl.building_id === b.id),
        )
        .sort((a, b2) => a.number - b2.number);

      const floorStack =
        bFloors.length > 0
          ? bFloors
          : Array.from({ length: 5 }, (_, idx) => ({
              id: `${b.id}-f-${idx + 1}`,
              number: idx + 1,
            })) as Floor[];

      floorStack.forEach((fl, fIdx) => {
        const isSelectedFloor = fl.id === selectedFloorId;
        const isSelectedBuilding = b.id === selectedBuildingId;

        const floorMat = new THREE.MeshStandardMaterial({
          color: isSelectedFloor
            ? 0x38bdf8
            : isSelectedBuilding
              ? 0x1a73e8
              : 0x334155,
          emissive: isSelectedFloor ? 0x0284c7 : 0x000000,
          emissiveIntensity: isSelectedFloor ? 0.85 : 0,
          transparent: true,
          opacity: isSelectedFloor ? 0.95 : 0.78,
          metalness: 0.35,
          roughness: 0.25,
        });

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 4.4), floorMat);
        mesh.position.set(tx, 0.9 + fIdx * 1.32, 0);
        mesh.userData = {
          buildingId: b.id,
          floorId: fl.id,
          floorNumber: fl.number,
        } satisfies FloorMeshMeta;
        scene.add(mesh);
        clickableMeshes.push(mesh);

        // Glowing edge outline
        const edges = new THREE.EdgesGeometry(mesh.geometry);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({
            color: isSelectedFloor ? 0xe0f2fe : 0x60a5fa,
            transparent: true,
            opacity: isSelectedFloor ? 0.95 : 0.35,
          }),
        );
        mesh.add(line);
      });

      // Roof beacon
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      beacon.position.set(tx, 0.9 + floorStack.length * 1.32 + 0.3, 0);
      scene.add(beacon);
    });

    // Click to select floor
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const meta = hits[0].object.userData as FloorMeshMeta;
        if (meta.buildingId !== "demo") {
          setSelectedBuildingId(meta.buildingId);
          setSelectedFloorId(meta.floorId);
        }
      }
    };
    renderer.domElement.addEventListener("click", onClick);

    const onResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || width;
      const h = mountRef.current.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      stars.rotation.y += 0.00025;
      ring.rotation.z += 0.001;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("click", onClick);
      controls.dispose();
      renderer.dispose();
    };
  }, [open, buildings, floors, flats, selectedBuildingId, selectedFloorId]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-4 z-50 flex flex-col overflow-hidden rounded-[var(--nf-radius-lg)] border border-slate-700/80 bg-[#050816] text-slate-100 nf-shadow-lg sm:inset-8">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Building2 className="size-5 text-sky-400" aria-hidden />
              <div>
                <Dialog.Title className="text-sm font-semibold text-white">
                  3D Society Tower Visualizer
                </Dialog.Title>
                <Dialog.Description className="text-xs text-slate-400">
                  Drag to orbit, scroll to zoom, or click any floor to inspect its flats.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                className="rounded-full p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close visualizer"
              >
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Body: 3D canvas + Inspector sidebar */}
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div ref={mountRef} className="relative min-h-[300px] flex-1 cursor-grab active:cursor-grabbing" />

            <aside className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-t border-slate-800 bg-slate-950/90 p-5 lg:w-80 lg:border-l lg:border-t-0">
              {loading ? (
                <p className="text-xs text-slate-400">Loading society towers…</p>
              ) : (
                <>
                  {/* Tower selector */}
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Building2 className="size-3.5 text-sky-400" /> Tower
                    </label>
                    <select
                      value={selectedBuildingId}
                      onChange={(e) => setSelectedBuildingId(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
                    >
                      {buildings.length === 0 ? (
                        <option value="">No towers yet</option>
                      ) : (
                        buildings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Floor selector */}
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Layers className="size-3.5 text-sky-400" /> Floor
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {buildingFloors.length === 0 ? (
                        <p className="text-xs text-slate-500">No floors found for this tower.</p>
                      ) : (
                        buildingFloors.map((fl) => (
                          <button
                            key={fl.id}
                            type="button"
                            onClick={() => setSelectedFloorId(fl.id)}
                            className={
                              fl.id === selectedFloorId
                                ? "rounded-full bg-sky-500 px-3 py-1 text-xs font-semibold text-white"
                                : "rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 hover:border-sky-500/60"
                            }
                          >
                            {fl.name || `Floor ${fl.number}`}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Flat selector */}
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <DoorOpen className="size-3.5 text-sky-400" /> Flat
                    </label>
                    <select
                      value={selectedFlatId}
                      onChange={(e) => setSelectedFlatId(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
                    >
                      {floorFlats.length === 0 ? (
                        <option value="">No flats on this floor</option>
                      ) : (
                        floorFlats.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.flat_number} {f.flat_type ? `· ${f.flat_type}` : ""}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Flat details card */}
                  {selectedFlat && (
                    <div className="space-y-3 rounded-xl border border-sky-500/30 bg-sky-950/25 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-lg font-semibold text-white">
                          {selectedFlat.flat_number}
                        </p>
                        <NFStatusBadge
                          status={selectedFlat.occupancy_status}
                          tone={
                            selectedFlat.occupancy_status === "VACANT"
                              ? "neutral"
                              : selectedFlat.occupancy_status === "RENTED"
                                ? "info"
                                : "success"
                          }
                        />
                      </div>

                      <dl className="space-y-2 text-xs">
                        <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                          <dt className="text-slate-400">Building</dt>
                          <dd className="font-medium text-slate-100">{selectedFlat.building_name}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                          <dt className="text-slate-400">Floor</dt>
                          <dd className="font-medium text-slate-100">{selectedFlat.floor_name}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                          <dt className="text-slate-400">Type</dt>
                          <dd className="font-medium text-sky-300">
                            {selectedFlat.flat_type || "—"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                          <dt className="text-slate-400">Built-up area</dt>
                          <dd className="tabular-nums font-medium text-slate-100">
                            {formatNumber(Number(selectedFlat.area_sqft))} sqft
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                          <dt className="text-slate-400">Carpet area</dt>
                          <dd className="tabular-nums font-medium text-slate-100">
                            {selectedFlat.carpet_area_sqft
                              ? `${formatNumber(Number(selectedFlat.carpet_area_sqft))} sqft`
                              : "—"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-400">Residents</dt>
                          <dd className="tabular-nums font-medium text-slate-100">
                            {selectedFlat.resident_count}
                          </dd>
                        </div>
                      </dl>

                      {/* Resident details */}
                      <div className="border-t border-slate-800 pt-3">
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-400">
                          <Users className="size-3.5" /> Resident details
                        </p>
                        {loadingResidents ? (
                          <p className="text-xs text-slate-400">Loading residents…</p>
                        ) : flatResidents.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No residents linked to this flat.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {flatResidents.map((r) => (
                              <li
                                key={r.id}
                                className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate font-medium text-white">
                                    {r.full_name}
                                  </span>
                                  <span className="shrink-0 rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                                    {r.resident_type}
                                    {r.is_primary ? " · Primary" : ""}
                                  </span>
                                </div>
                                {r.email && (
                                  <p className="mt-1 flex items-center gap-1.5 truncate text-slate-300">
                                    <Mail className="size-3 shrink-0 text-slate-500" />
                                    {r.email}
                                  </p>
                                )}
                                {r.phone && (
                                  <p className="mt-0.5 flex items-center gap-1.5 text-slate-300">
                                    <Phone className="size-3 shrink-0 text-slate-500" />
                                    {formatPhone(r.phone)}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
