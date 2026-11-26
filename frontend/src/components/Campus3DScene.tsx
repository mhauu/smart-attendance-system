import React, { useState, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';

interface Campus3DSceneProps {
  onNavigate: (route: string) => void;
}

interface BuildingProps {
  position: [number, number, number];
  size: [number, number, number];
  label: string;
  sublabel: string;
  route: string;
  accentColor: string;
  roofColor?: string;
  onNavigate: (route: string) => void;
  hasClockTower?: boolean;
  isLibrary?: boolean;
}

const PALETTE = {
  sky: '#A8D0E6',
  navy: '#24305E',
  royal: '#374785',
  coral: '#F76C6C',
  yellow: '#F8E9A1',
  white: '#FFFFFF',
  lawn: '#CFE8D5',
  road: '#E2E8F0',
  walkway: '#F8E9A1',
  treeDark: '#2E6F40',
  treeLight: '#4A935E',
};

const Building: React.FC<BuildingProps> = ({
  position,
  size,
  label,
  sublabel,
  route,
  accentColor,
  roofColor = PALETTE.navy,
  onNavigate,
  hasClockTower = false,
  isLibrary = false,
}) => {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const [w, h, d] = size;

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const targetY = hovered ? 0.14 : 0;
    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      targetY,
      Math.min(1, delta * 8)
    );
  });

  return (
    <group
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onNavigate(route);
      }}
    >
      <group ref={groupRef}>
        {isLibrary ? (
          <>
            {/* Cylindrical modern library */}
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w * 0.52, w * 0.56, h, 24]} />
              <meshStandardMaterial
                color={PALETTE.white}
                emissive={hovered ? accentColor : '#000000'}
                emissiveIntensity={hovered ? 0.12 : 0}
                roughness={0.45}
              />
            </mesh>
            {/* Glass ring */}
            <mesh position={[0, h * 0.55, 0]}>
              <cylinderGeometry args={[w * 0.535, w * 0.535, h * 0.28, 24]} />
              <meshStandardMaterial color={PALETTE.royal} roughness={0.2} metalness={0.2} />
            </mesh>
            {/* Roof cap */}
            <mesh position={[0, h + 0.12, 0]} castShadow>
              <cylinderGeometry args={[w * 0.45, w * 0.56, 0.24, 24]} />
              <meshStandardMaterial color={roofColor} roughness={0.6} />
            </mesh>
            {/* Skylight dome */}
            <mesh position={[0, h + 0.3, 0]}>
              <sphereGeometry args={[w * 0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={PALETTE.sky} roughness={0.15} metalness={0.3} />
            </mesh>
          </>
        ) : (
          <>
            {/* Main white building body */}
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial
                color={PALETTE.white}
                emissive={hovered ? accentColor : '#000000'}
                emissiveIntensity={hovered ? 0.1 : 0}
                roughness={0.5}
              />
            </mesh>

            {/* Architectural Roof */}
            <mesh position={[0, h + 0.12, 0]} castShadow>
              <boxGeometry args={[w + 0.14, 0.24, d + 0.14]} />
              <meshStandardMaterial color={roofColor} roughness={0.6} />
            </mesh>

            {/* Accent architectural band */}
            <mesh position={[0, h - 0.15, d / 2 + 0.02]}>
              <boxGeometry args={[w * 0.85, 0.14, 0.04]} />
              <meshStandardMaterial color={accentColor} />
            </mesh>

            {/* Window strips */}
            {[0.32, 0.62].map((yFactor, idx) => (
              <mesh key={idx} position={[0, h * yFactor, d / 2 + 0.015]}>
                <boxGeometry args={[w * 0.78, h * 0.16, 0.03]} />
                <meshStandardMaterial color={PALETTE.royal} roughness={0.25} metalness={0.15} />
              </mesh>
            ))}

            {/* Entrance Canopy */}
            <mesh position={[0, 0.45, d / 2 + 0.22]} castShadow>
              <boxGeometry args={[w * 0.38, 0.08, 0.44]} />
              <meshStandardMaterial color={accentColor} />
            </mesh>

            {/* Optional Clock Tower for Main Building */}
            {hasClockTower && (
              <group position={[0, h + 0.24, 0]}>
                <mesh position={[0, 0.55, 0]} castShadow>
                  <boxGeometry args={[0.7, 1.1, 0.7]} />
                  <meshStandardMaterial color={PALETTE.white} />
                </mesh>
                <mesh position={[0, 1.25, 0]} castShadow>
                  <coneGeometry args={[0.56, 0.55, 4]} />
                  <meshStandardMaterial color={PALETTE.coral} />
                </mesh>
                {/* Clock face */}
                <mesh position={[0, 0.65, 0.36]}>
                  <circleGeometry args={[0.18, 16]} />
                  <meshStandardMaterial color={PALETTE.yellow} />
                </mesh>
              </group>
            )}
          </>
        )}

        {/* Hover Floating Label */}
        {hovered && (
          <Html position={[0, h + (hasClockTower ? 1.9 : 0.9), 0]} center distanceFactor={14}>
            <div className="pointer-events-none select-none bg-[#24305E] text-white px-3 py-2 rounded-lg shadow-xl border border-[#A8D0E6]/50 whitespace-nowrap">
              <div className="text-xs font-bold leading-tight">{label}</div>
              <div className="text-[10px] text-[#F8E9A1] font-medium mt-0.5">{sublabel}</div>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

const Tree: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={scale}>
    <mesh position={[0, 0.22, 0]} castShadow>
      <cylinderGeometry args={[0.06, 0.08, 0.44, 6]} />
      <meshStandardMaterial color="#6B4F3A" roughness={0.9} />
    </mesh>
    <mesh position={[0, 0.62, 0]} castShadow>
      <dodecahedronGeometry args={[0.32, 0]} />
      <meshStandardMaterial color={PALETTE.treeLight} roughness={0.8} />
    </mesh>
    <mesh position={[0.12, 0.48, 0.08]} castShadow>
      <dodecahedronGeometry args={[0.2, 0]} />
      <meshStandardMaterial color={PALETTE.treeDark} roughness={0.8} />
    </mesh>
  </group>
);

const Bench: React.FC<{ position: [number, number, number]; rotationY?: number }> = ({
  position,
  rotationY = 0,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.14, 0]} castShadow>
      <boxGeometry args={[0.45, 0.06, 0.18]} />
      <meshStandardMaterial color={PALETTE.yellow} />
    </mesh>
    <mesh position={[0, 0.24, -0.07]} castShadow>
      <boxGeometry args={[0.45, 0.14, 0.04]} />
      <meshStandardMaterial color={PALETTE.navy} />
    </mesh>
  </group>
);

const WalkingStudent: React.FC<{
  pathRadius: number;
  speed: number;
  offset: number;
  shirtColor: string;
  reducedMotion: boolean;
}> = ({ pathRadius, speed, offset, shirtColor, reducedMotion }) => {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = reducedMotion ? offset : clock.getElapsedTime() * speed + offset;
    const x = Math.cos(t) * pathRadius;
    const z = Math.sin(t) * pathRadius * 0.65;
    ref.current.position.set(x, 0, z);
    ref.current.rotation.y = -t;
  });

  return (
    <group ref={ref}>
      <mesh position={[0, 0.18, 0]} castShadow>
        <capsuleGeometry args={[0.07, 0.16, 4, 8]} />
        <meshStandardMaterial color={shirtColor} />
      </mesh>
      <mesh position={[0, 0.36, 0]} castShadow>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial color="#F3D2B3" />
      </mesh>
    </group>
  );
};

const CampusEnvironment: React.FC<{ onNavigate: (route: string) => void; reducedMotion: boolean }> = ({
  onNavigate,
  reducedMotion,
}) => {
  const trees: Array<{ pos: [number, number, number]; scale: number }> = useMemo(
    () => [
      { pos: [-5.2, 0, -3.5], scale: 1.1 },
      { pos: [-4.6, 0, 3.6], scale: 0.9 },
      { pos: [-2.0, 0, 4.2], scale: 1.0 },
      { pos: [2.3, 0, 4.1], scale: 1.15 },
      { pos: [5.0, 0, 3.3], scale: 0.95 },
      { pos: [5.3, 0, -3.2], scale: 1.05 },
      { pos: [1.8, 0, -4.4], scale: 0.9 },
      { pos: [-1.8, 0, -4.3], scale: 1.0 },
    ],
    []
  );

  return (
    <group position={[0, -0.4, 0]}>
      {/* Campus Ground Base */}
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <boxGeometry args={[13.5, 0.3, 10.5]} />
        <meshStandardMaterial color={PALETTE.navy} roughness={0.8} />
      </mesh>

      {/* Green Lawn Surface */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <boxGeometry args={[13.0, 0.04, 10.0]} />
        <meshStandardMaterial color={PALETTE.lawn} roughness={0.9} />
      </mesh>

      {/* Central Courtyard */}
      <mesh position={[0, 0.035, 0.2]} receiveShadow>
        <cylinderGeometry args={[1.6, 1.6, 0.03, 32]} />
        <meshStandardMaterial color={PALETTE.yellow} roughness={0.7} />
      </mesh>

      {/* Main Cross Roads & Walkways */}
      <mesh position={[0, 0.03, 0.2]} receiveShadow>
        <boxGeometry args={[12.4, 0.02, 0.95]} />
        <meshStandardMaterial color={PALETTE.road} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <boxGeometry args={[0.95, 0.02, 9.4]} />
        <meshStandardMaterial color={PALETTE.road} roughness={0.85} />
      </mesh>

      {/* Central Monument / Emblem */}
      <mesh position={[0, 0.28, 0.2]} castShadow>
        <cylinderGeometry args={[0.25, 0.35, 0.45, 16]} />
        <meshStandardMaterial color={PALETTE.royal} />
      </mesh>
      <mesh position={[0, 0.62, 0.2]} castShadow>
        <octahedronGeometry args={[0.22]} />
        <meshStandardMaterial color={PALETTE.coral} />
      </mesh>

      {/* 1. Main University Building (Center-Back) -> Dashboard / Overview */}
      <Building
        position={[0, 0, -2.5]}
        size={[3.2, 1.9, 1.6]}
        label="Tòa Nhà Hiệu Bộ Trung Tâm"
        sublabel="Nhấp để xem Lớp học phần"
        route="/classes"
        accentColor={PALETTE.coral}
        roofColor={PALETTE.navy}
        onNavigate={onNavigate}
        hasClockTower
      />

      {/* 2. Lecture Hall A (Left) -> Attendance */}
      <Building
        position={[-3.8, 0, -1.5]}
        size={[2.3, 1.5, 1.8]}
        label="Giảng Đường A (Điểm danh)"
        sublabel="Nhấp để mở Sổ Điểm danh"
        route="/attendance"
        accentColor={PALETTE.royal}
        roofColor={PALETTE.navy}
        onNavigate={onNavigate}
      />

      {/* 3. Classroom Block B (Left-Front) -> Students */}
      <Building
        position={[-3.5, 0, 2.2]}
        size={[2.1, 1.25, 1.5]}
        label="Khu Lớp Học B (Sinh viên)"
        sublabel="Nhấp để xem Danh bạ Sinh viên"
        route="/students"
        accentColor={PALETTE.sky}
        roofColor={PALETTE.royal}
        onNavigate={onNavigate}
      />

      {/* 4. University Library (Right-Back) -> Analytics */}
      <Building
        position={[3.8, 0, -1.6]}
        size={[2.2, 1.45, 2.2]}
        label="Thư Viện & Phân Tích Dữ Liệu"
        sublabel="Nhấp để xem Phân tích Học vụ"
        route="/analytics"
        accentColor={PALETTE.royal}
        roofColor={PALETTE.navy}
        onNavigate={onNavigate}
        isLibrary
      />

      {/* 5. Academic Administration Building (Right-Front) -> Early Warnings */}
      <Building
        position={[3.6, 0, 2.2]}
        size={[2.2, 1.4, 1.5]}
        label="Trung Tâm Cảnh Báo Học Vụ"
        sublabel="Nhấp để xem Cảnh báo học vụ"
        route="/warnings"
        accentColor={PALETTE.coral}
        roofColor={PALETTE.navy}
        onNavigate={onNavigate}
      />

      {/* Trees & Benches */}
      {trees.map((t, idx) => (
        <Tree key={idx} position={t.pos} scale={t.scale} />
      ))}
      <Bench position={[-1.3, 0, 1.2]} rotationY={Math.PI / 4} />
      <Bench position={[1.3, 0, 1.2]} rotationY={-Math.PI / 4} />
      <Bench position={[1.3, 0, -0.8]} rotationY={(-3 * Math.PI) / 4} />

      {/* Walking miniature students */}
      <WalkingStudent pathRadius={2.2} speed={0.35} offset={0} shirtColor={PALETTE.royal} reducedMotion={reducedMotion} />
      <WalkingStudent pathRadius={2.5} speed={0.28} offset={2.1} shirtColor={PALETTE.coral} reducedMotion={reducedMotion} />
      <WalkingStudent pathRadius={1.9} speed={0.42} offset={4.2} shirtColor={PALETTE.navy} reducedMotion={reducedMotion} />
    </group>
  );
};

class WebGLErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const Campus3DScene: React.FC<Campus3DSceneProps> = ({ onNavigate }) => {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fallbackUI = (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#A8D0E6] text-[#24305E] p-6 text-center">
      <p className="font-bold text-sm">Khuôn viên Đại học Tương tác 3D</p>
      <p className="text-xs text-[#374785] mt-1">
        Thiết bị hiện tại không hỗ trợ WebGL. Vui lòng sử dụng menu bên trái để điều hướng.
      </p>
    </div>
  );

  return (
    <WebGLErrorBoundary fallback={fallbackUI}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [9.5, 7.2, 9.5], fov: 36, near: 0.1, far: 100 }}
        className="w-full h-full"
      >
        <color attach="background" args={[PALETTE.sky]} />
        <fog attach="fog" args={[PALETTE.sky, 18, 34]} />

        {/* Soft Daylight Lighting */}
        <ambientLight intensity={0.85} />
        <directionalLight
          position={[8, 14, 10]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-far={30}
          shadow-camera-left={-8}
          shadow-camera-right={8}
          shadow-camera-top={8}
          shadow-camera-bottom={-8}
        />
        <hemisphereLight args={['#FFFFFF', '#A8D0E6', 0.4]} />

        <CampusEnvironment onNavigate={onNavigate} reducedMotion={reducedMotion} />

        <ContactShadows position={[0, -0.42, 0]} opacity={0.28} scale={20} blur={2} far={6} />

        <OrbitControls
          enablePan={false}
          minDistance={6.5}
          maxDistance={17}
          minPolarAngle={Math.PI / 6}
          maxPolarAngle={Math.PI / 2.35}
          enableDamping
          dampingFactor={0.07}
          autoRotate={!reducedMotion}
          autoRotateSpeed={0.35}
        />
      </Canvas>
    </WebGLErrorBoundary>
  );
};
