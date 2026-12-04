'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  aggregateGlobePoints,
  findCountryByWorldAtlasFeature,
  latLonToVector3,
  vector3ToLatLon,
  type GlobeClusterPoint,
  type SelectedPlace,
} from '@/lib/radio/globe-data';
import type { RadioBrowserStation, RadioCountry } from '@/lib/radio/directory';

interface EarthGlobe3DProps {
  countries: RadioCountry[];
  stations: RadioBrowserStation[];
  selectedPlace: SelectedPlace;
  onSelectPlace: (place: SelectedPlace) => void;
  reducedMotion?: boolean;
}

const GLOBE_RADIUS = 1.5;

function buildCoastlineGeometry(): THREE.BufferGeometry {
  const geojson = feature(
    countriesAtlas as unknown as Parameters<typeof feature>[0],
    (countriesAtlas as unknown as { objects: { countries: Parameters<typeof feature>[1] } }).objects.countries
  ) as unknown as {
    features: Array<{
      id?: string | number;
      properties?: { name?: string };
      geometry: { type: string; coordinates: unknown };
    }>;
  };

  const positions: number[] = [];
  const addRing = (ring: number[][]) => {
    for (let i = 0; i < ring.length - 1; i++) {
      const [lon1, lat1] = ring[i];
      const [lon2, lat2] = ring[i + 1];
      const [x1, y1, z1] = latLonToVector3(lat1, lon1, GLOBE_RADIUS + 0.004);
      const [x2, y2, z2] = latLonToVector3(lat2, lon2, GLOBE_RADIUS + 0.004);
      positions.push(x1, y1, z1, x2, y2, z2);
    }
  };

  for (const f of geojson.features) {
    if (f.geometry.type === 'Polygon') {
      const rings = f.geometry.coordinates as number[][][];
      rings.forEach(addRing);
    } else if (f.geometry.type === 'MultiPolygon') {
      const polys = f.geometry.coordinates as number[][][][];
      polys.forEach((poly) => poly.forEach(addRing));
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geom;
}

function GlobeScene({
  countries,
  stations,
  selectedPlace,
  onSelectPlace,
  onHoverInfo,
  reducedMotion,
}: EarthGlobe3DProps & {
  onHoverInfo: (info: { name: string; count?: number } | null) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const { camera } = useThree();
  const [zoomDistance, setZoomDistance] = useState(4.2);

  const coastlineGeom = useMemo(() => buildCoastlineGeometry(), []);

  useFrame((_, delta) => {
    const dist = camera.position.length();
    if (Math.abs(dist - zoomDistance) > 0.35) {
      setZoomDistance(dist);
    }
    if (groupRef.current && !reducedMotion) {
      groupRef.current.rotation.y += delta * 0.045;
    }
  });

  const clusterPoints: GlobeClusterPoint[] = useMemo(
    () => aggregateGlobePoints(stations, countries, zoomDistance),
    [stations, countries, zoomDistance]
  );

  const countryCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of countries) {
      map.set(c.iso_3166_1.toUpperCase(), c.stationcount);
    }
    return map;
  }, [countries]);

  const selectedPinPos = useMemo(() => {
    if (selectedPlace.lat !== undefined && selectedPlace.lon !== undefined) {
      return latLonToVector3(selectedPlace.lat, selectedPlace.lon, GLOBE_RADIUS + 0.025);
    }
    return null;
  }, [selectedPlace]);

  const handleSphereClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!groupRef.current) return;
    const localPt = groupRef.current.worldToLocal(e.point.clone());
    const { lat, lon } = vector3ToLatLon(localPt.x, localPt.y, localPt.z);
    onSelectPlace({
      kind: 'point',
      label: `${lat.toFixed(1)}°, ${lon.toFixed(1)}°`,
      lat,
      lon,
      radiusKm: selectedPlace.radiusKm || 100,
    });
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const dir = e.point.clone().normalize();
    camera.position.copy(dir.multiplyScalar(2.65));
  };

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 3, 5]} intensity={1.1} color="#dbeafe" />
      <pointLight position={[-4, -3, -4]} intensity={0.45} color="#38bdf8" />

      <group ref={groupRef}>
        {/* Dark stylized Earth */}
        <mesh onClick={handleSphereClick} onDoubleClick={handleDoubleClick}>
          <sphereGeometry args={[GLOBE_RADIUS, 64, 64]} />
          <meshStandardMaterial
            color="#071220"
            roughness={0.85}
            metalness={0.15}
          />
        </mesh>

        {/* Subtle Graticule */}
        <mesh>
          <sphereGeometry args={[GLOBE_RADIUS + 0.001, 24, 16]} />
          <meshBasicMaterial color="#1e3a5f" wireframe transparent opacity={0.14} />
        </mesh>

        {/* Country Boundaries */}
        <lineSegments geometry={coastlineGeom}>
          <lineBasicMaterial color="#38bdf8" transparent opacity={0.48} />
        </lineSegments>

        {/* Subtle Atmosphere Glow */}
        <mesh>
          <sphereGeometry args={[GLOBE_RADIUS * 1.045, 48, 48]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.08}
            side={THREE.BackSide}
          />
        </mesh>

        {/* Station Density Dots */}
        {clusterPoints.map((pt) => {
          const pos = latLonToVector3(pt.lat, pt.lon, GLOBE_RADIUS + 0.015);
          const size = Math.min(0.055, 0.016 + Math.log10(pt.count + 1) * 0.012);
          const cCount = pt.countryCode
            ? countryCountByCode.get(pt.countryCode.toUpperCase()) ?? pt.count
            : pt.count;

          return (
            <mesh
              key={pt.id}
              position={pos}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverInfo({ name: pt.label, count: cCount });
              }}
              onPointerOut={() => onHoverInfo(null)}
              onClick={(e) => {
                e.stopPropagation();
                if (pt.countryCode && zoomDistance > 3.5) {
                  const matched = findCountryByWorldAtlasFeature(undefined, pt.label);
                  onSelectPlace({
                    kind: 'country',
                    label: matched?.name || pt.label,
                    countryCode: pt.countryCode,
                    countryName: matched?.name || pt.label,
                    lat: pt.lat,
                    lon: pt.lon,
                  });
                } else {
                  onSelectPlace({
                    kind: 'point',
                    label: pt.label,
                    countryCode: pt.countryCode,
                    lat: pt.lat,
                    lon: pt.lon,
                    radiusKm: selectedPlace.radiusKm || 100,
                  });
                }
              }}
            >
              <sphereGeometry args={[size, 10, 10]} />
              <meshBasicMaterial color="#22d3ee" />
            </mesh>
          );
        })}

        {/* Selected Place Pin */}
        {selectedPinPos && (
          <mesh position={selectedPinPos}>
            <sphereGeometry args={[0.045, 16, 16]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        )}
      </group>

      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={2.15}
        maxDistance={6.2}
        rotateSpeed={0.65}
        zoomSpeed={0.85}
      />
    </>
  );
}

export default function EarthGlobe3D(props: EarthGlobe3DProps) {
  const [hoverInfo, setHoverInfo] = useState<{ name: string; count?: number } | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) setWebglError(true);
    } catch {
      setWebglError(true);
    }
  }, []);

  if (webglError) {
    return null;
  }

  return (
    <div className="relative w-full h-[300px] sm:h-[360px] rounded-2xl bg-[#040812] border border-white/10 overflow-hidden">
      <Canvas
        camera={{ position: [0, 0.8, 4.1], fov: 42 }}
        dpr={[1, 2]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', () => setWebglError(true));
        }}
      >
        <GlobeScene {...props} onHoverInfo={setHoverInfo} />
      </Canvas>

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1.5 rounded-lg bg-black/80 border border-cyan-400/40 text-xs text-white shadow-lg">
          <span className="font-bold">{hoverInfo.name}</span>
          {hoverInfo.count !== undefined && (
            <span className="ml-2 text-cyan-300 font-mono">{hoverInfo.count} stations</span>
          )}
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] text-zinc-400 bg-black/55 px-2 py-0.5 rounded">
        Drag to rotate • Scroll to zoom • Click to select place
      </div>
    </div>
  );
}
