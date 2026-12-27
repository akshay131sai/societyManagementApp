import { useFrame, useThree } from "@react-three/fiber/native";
import React, { useEffect, useRef } from "react";
import * as THREE from "three";

import type { CameraPose, ProjectedLabel, TowerModel, ViewLevel } from "./types";

export interface OrbitControlState {
  // User gesture deltas consumed inside useFrame (never triggers React renders)
  pendingRotateX: number;
  pendingRotateY: number;
  pendingZoomScale: number;
  pendingPanX: number;
  pendingPanY: number;
  userInteracting: boolean;
}

interface CameraRigProps {
  desiredPose: CameraPose;
  poseVersion: number;
  orbitRef: React.MutableRefObject<OrbitControlState>;
  towers: TowerModel[];
  viewLevel: ViewLevel;
  onLabelsProjected: (labels: ProjectedLabel[]) => void;
}

const MIN_POLAR = 0.22;
const MAX_POLAR = Math.PI * 0.47;
const MIN_RADIUS = 5.5;
const MAX_RADIUS = 135;

export function CameraRig({
  desiredPose,
  poseVersion,
  orbitRef,
  towers,
  viewLevel,
  onLabelsProjected,
}: CameraRigProps) {
  const { camera, size } = useThree();

  // Current spherical orbit state + current target
  const targetRef = useRef(new THREE.Vector3(desiredPose.target.x, desiredPose.target.y, desiredPose.target.z));
  const goalTargetRef = useRef(new THREE.Vector3(desiredPose.target.x, desiredPose.target.y, desiredPose.target.z));

  const initOffset = new THREE.Vector3(
    desiredPose.position.x - desiredPose.target.x,
    desiredPose.position.y - desiredPose.target.y,
    desiredPose.position.z - desiredPose.target.z,
  );
  const initSpherical = new THREE.Spherical().setFromVector3(initOffset);

  const sphericalRef = useRef(
    new THREE.Spherical(
      Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, initSpherical.radius)),
      Math.max(MIN_POLAR, Math.min(MAX_POLAR, initSpherical.phi)),
      initSpherical.theta,
    ),
  );
  const goalSphericalRef = useRef(sphericalRef.current.clone());
  const transitioningRef = useRef(false);

  // Reusable scratch objects (zero per-frame allocations)
  const offsetVecRef = useRef(new THREE.Vector3());
  const forwardVecRef = useRef(new THREE.Vector3());
  const rightVecRef = useRef(new THREE.Vector3());
  const upVecRef = useRef(new THREE.Vector3());
  const projVecRef = useRef(new THREE.Vector3());
  const lastLabelUpdateRef = useRef(0);
  const lastSignatureRef = useRef("");

  // Trigger smooth transition whenever poseVersion changes
  useEffect(() => {
    goalTargetRef.current.set(
      desiredPose.target.x,
      desiredPose.target.y,
      desiredPose.target.z,
    );
    offsetVecRef.current.set(
      desiredPose.position.x - desiredPose.target.x,
      desiredPose.position.y - desiredPose.target.y,
      desiredPose.position.z - desiredPose.target.z,
    );
    goalSphericalRef.current.setFromVector3(offsetVecRef.current);
    goalSphericalRef.current.radius = Math.max(
      MIN_RADIUS,
      Math.min(MAX_RADIUS, goalSphericalRef.current.radius),
    );
    goalSphericalRef.current.phi = Math.max(
      MIN_POLAR,
      Math.min(MAX_POLAR, goalSphericalRef.current.phi),
    );

    // Take shortest angular wrap for theta
    let dTheta = goalSphericalRef.current.theta - sphericalRef.current.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;
    goalSphericalRef.current.theta = sphericalRef.current.theta + dTheta;

    transitioningRef.current = true;
  }, [desiredPose, poseVersion]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const orbit = orbitRef.current;

    // Consume gesture deltas (cancels auto transition immediately when user grabs scene)
    const hasGesture =
      Math.abs(orbit.pendingRotateX) > 0.0001 ||
      Math.abs(orbit.pendingRotateY) > 0.0001 ||
      Math.abs(orbit.pendingZoomScale - 1) > 0.0005 ||
      Math.abs(orbit.pendingPanX) > 0.01 ||
      Math.abs(orbit.pendingPanY) > 0.01;

    if (hasGesture) {
      transitioningRef.current = false;

      // Apply rotation
      goalSphericalRef.current.theta -= orbit.pendingRotateX;
      goalSphericalRef.current.phi = Math.max(
        MIN_POLAR,
        Math.min(MAX_POLAR, goalSphericalRef.current.phi - orbit.pendingRotateY),
      );
      sphericalRef.current.theta = goalSphericalRef.current.theta;
      sphericalRef.current.phi = goalSphericalRef.current.phi;

      // Apply zoom
      if (orbit.pendingZoomScale > 0) {
        goalSphericalRef.current.radius = Math.max(
          MIN_RADIUS,
          Math.min(MAX_RADIUS, goalSphericalRef.current.radius * orbit.pendingZoomScale),
        );
        sphericalRef.current.radius = goalSphericalRef.current.radius;
      }

      // Apply pan in camera XZ plane
      if (Math.abs(orbit.pendingPanX) > 0.01 || Math.abs(orbit.pendingPanY) > 0.01) {
        camera.getWorldDirection(forwardVecRef.current);
        forwardVecRef.current.y = 0;
        if (forwardVecRef.current.lengthSq() > 0.0001) {
          forwardVecRef.current.normalize();
        }
        rightVecRef.current.crossVectors(forwardVecRef.current, THREE.Object3D.DEFAULT_UP).normalize();
        upVecRef.current.copy(forwardVecRef.current);

        const panFactor = Math.max(0.015, sphericalRef.current.radius * 0.0014);
        goalTargetRef.current.addScaledVector(rightVecRef.current, -orbit.pendingPanX * panFactor);
        goalTargetRef.current.addScaledVector(upVecRef.current, orbit.pendingPanY * panFactor);
        // Keep target above ground & within reasonable complex bounds
        goalTargetRef.current.x = Math.max(-75, Math.min(75, goalTargetRef.current.x));
        goalTargetRef.current.z = Math.max(-75, Math.min(75, goalTargetRef.current.z));
        targetRef.current.copy(goalTargetRef.current);
      }

      orbit.pendingRotateX = 0;
      orbit.pendingRotateY = 0;
      orbit.pendingZoomScale = 1;
      orbit.pendingPanX = 0;
      orbit.pendingPanY = 0;
    }

    // Smooth exponential easing toward goal pose
    const alpha = transitioningRef.current ? 1 - Math.exp(-5.2 * dt) : 1 - Math.exp(-12 * dt);
    targetRef.current.lerp(goalTargetRef.current, alpha);
    sphericalRef.current.radius = THREE.MathUtils.lerp(
      sphericalRef.current.radius,
      goalSphericalRef.current.radius,
      alpha,
    );
    sphericalRef.current.phi = THREE.MathUtils.lerp(
      sphericalRef.current.phi,
      goalSphericalRef.current.phi,
      alpha,
    );
    sphericalRef.current.theta = THREE.MathUtils.lerp(
      sphericalRef.current.theta,
      goalSphericalRef.current.theta,
      alpha,
    );

    offsetVecRef.current.setFromSpherical(sphericalRef.current);
    camera.position.copy(targetRef.current).add(offsetVecRef.current);
    camera.lookAt(targetRef.current);

    if (transitioningRef.current) {
      const targetDist = targetRef.current.distanceTo(goalTargetRef.current);
      const rDiff = Math.abs(sphericalRef.current.radius - goalSphericalRef.current.radius);
      const angDiff =
        Math.abs(sphericalRef.current.phi - goalSphericalRef.current.phi) +
        Math.abs(sphericalRef.current.theta - goalSphericalRef.current.theta);
      if (targetDist < 0.05 && rDiff < 0.08 && angDiff < 0.005) {
        transitioningRef.current = false;
      }
    }

    // Throttled projection of tower labels to native RN overlay (~16Hz)
    const now = state.clock.elapsedTime;
    if (viewLevel === "complex" && now - lastLabelUpdateRef.current > 0.06) {
      lastLabelUpdateRef.current = now;
      const nextLabels: ProjectedLabel[] = [];
      let sig = "";
      for (const tower of towers) {
        projVecRef.current.set(tower.x, tower.totalHeight + 2.6, tower.z);
        projVecRef.current.project(camera);
        const visible =
          projVecRef.current.z > -1 &&
          projVecRef.current.z < 1 &&
          projVecRef.current.x > -1.05 &&
          projVecRef.current.x < 1.05 &&
          projVecRef.current.y > -1.05 &&
          projVecRef.current.y < 1.05;
        const sx = Math.round(((projVecRef.current.x + 1) * 0.5) * size.width);
        const sy = Math.round(((1 - projVecRef.current.y) * 0.5) * size.height);
        sig += `${tower.id}:${sx}:${sy}:${visible ? 1 : 0}|`;
        nextLabels.push({
          id: tower.id,
          text: tower.name,
          subtext: `${tower.code} · ${tower.floors.length}F`,
          x: sx,
          y: sy,
          visible,
          kind: "tower",
        });
      }
      if (sig !== lastSignatureRef.current) {
        lastSignatureRef.current = sig;
        onLabelsProjected(nextLabels);
      }
    } else if (viewLevel !== "complex" && lastSignatureRef.current !== "") {
      lastSignatureRef.current = "";
      onLabelsProjected([]);
    }
  });

  return null;
}
