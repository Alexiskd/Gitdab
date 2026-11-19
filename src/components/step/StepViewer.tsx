import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Bounds, Edges, Grid, OrbitControls } from "@react-three/drei";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import LinearProgress from "@mui/material/LinearProgress";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Alert from "@mui/material/Alert";
import LayersIcon from "@mui/icons-material/Layers";
import CenterFocusStrongIcon from "@mui/icons-material/CenterFocusStrong";
import type { StepWorkerMesh, StepWorkerResponse } from "./stepWorker";
import { ghBytes } from "../../api/github";

interface StepMesh {
  geometry: THREE.BufferGeometry;
  hasVertexColors: boolean;
  color: string;
}

const FALLBACK_COLOR = "#6ea8ff";
const EDGE_TRIANGLE_BUDGET = 160_000;

const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

const baseHex = (c?: [number, number, number, number?]) => {
  if (!c || c.length < 3) return null;
  const to255 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return `#${[c[0], c[1], c[2]].map((v) => to255(v).toString(16).padStart(2, "0")).join("")}`;
};

function buildGeometry(m: StepWorkerMesh): StepMesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(m.position, 3));

  const meshColor = new THREE.Color(baseHex(m.color) ?? FALLBACK_COLOR);
  const vertexColors = new Float32Array((m.position.length / 3) * 3);
  for (let i = 0; i < vertexColors.length; i += 3) {
    vertexColors[i] = meshColor.r;
    vertexColors[i + 1] = meshColor.g;
    vertexColors[i + 2] = meshColor.b;
  }

  for (const face of m.brepFaces) {
    const faceColor = new THREE.Color(baseHex(face.color) ?? baseHex(m.color) ?? FALLBACK_COLOR);
    for (let i = face.first; i < Math.min(face.first + face.count, m.index.length); i++) {
      const v = m.index[i] * 3;
      vertexColors[v] = faceColor.r;
      vertexColors[v + 1] = faceColor.g;
      vertexColors[v + 2] = faceColor.b;
    }
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(vertexColors, 3));

  if (m.normal) {
    geometry.setAttribute("normal", new THREE.BufferAttribute(m.normal, 3));
  } else {
    geometry.computeVertexNormals();
  }
  if (m.index.length) {
    geometry.setIndex(new THREE.BufferAttribute(m.index, 1));
  }
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  const hasVertexColors = m.brepFaces.some((f) => f.color) || !!m.color;
  return { geometry, hasVertexColors, color: baseHex(m.color) ?? FALLBACK_COLOR };
}

export default function StepViewer({ owner, repo, path, branch, fileName }: {
  owner: string;
  repo: string;
  path: string;
  branch: string;
  fileName: string;
}) {
  const [meshes, setMeshes] = useState<StepMesh[] | null>(null);
  const [stats, setStats] = useState({ surfaces: 0, triangles: 0 });
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState("Téléchargement du fichier…");
  const [error, setError] = useState<string | null>(null);
  const [showEdges, setShowEdges] = useState(true);
  const [shot, setShot] = useState(0);
  const totalTriangles = useMemo(
    () => meshes?.reduce((acc, m) => acc + (m.geometry.getIndex()?.count ?? 0) / 3, 0) ?? 0,
    [meshes]
  );

  useEffect(() => {
    let dead = false;
    const geometries: THREE.BufferGeometry[] = [];
    const worker = new Worker(new URL("./stepWorker.ts", import.meta.url), { type: "module" });
    setMeshes(null);
    setLoading(true);
    setError(null);
    setProgress("Téléchargement du fichier…");

    worker.onmessage = (ev: MessageEvent<StepWorkerResponse>) => {
      if (dead) return;
      const res = ev.data;
      if (!res.ok) {
        setError(res.error);
        setProgress("");
        setLoading(false);
        return;
      }
      setProgress("Assemblage de la maquette 3D…");
      try {
        const next = res.meshes.map((m) => {
          const built = buildGeometry(m);
          geometries.push(built.geometry);
          return built;
        });
        const triangles = next.reduce(
          (acc, m) => acc + (m.geometry.getIndex()?.count ?? 0) / 3,
          0
        );
        setStats({ surfaces: next.length, triangles: Math.round(triangles) });
        setMeshes(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Impossible de construire la maquette.");
      } finally {
        setProgress("");
        setLoading(false);
      }
    };
    worker.onerror = () => {
      if (!dead) {
        setError("Le moteur 3D (WebAssembly) n'a pas pu démarrer.");
        setLoading(false);
      }
    };

    (async () => {
      try {
        const bytes = await ghBytes(
          `/repos/${owner}/${repo}/contents/${encodePath(path)}${branch ? `?ref=${branch}` : ""}`
        );
        if (dead) return;
        setProgress("Analyse du fichier (moteur Open CASCADE en Web Worker)…");
        if (bytes.byteLength > 120_000_000) {
          throw new Error("Fichier STEP trop volumineux (> 120 Mo).");
        }
        worker.postMessage({ id: 1, bytes: bytes.buffer }, [bytes.buffer]);
      } catch (e) {
        if (!dead) {
          setError(e instanceof Error ? e.message : "Téléchargement impossible.");
          setLoading(false);
        }
      }
    })();

    return () => {
      dead = true;
      worker.terminate();
      geometries.forEach((g) => g.dispose());
    };
  }, [owner, repo, path, branch]);

  return (
    <Box sx={{ position: "relative", width: "100%", height: "100%", bgcolor: "#0a0f16" }}>
      {error && (
        <Alert severity="error" sx={{ m: 1.5 }}>
          {error}
        </Alert>
      )}

      {loading && !error && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.5,
            zIndex: 2,
          }}
        >
          <LinearProgress sx={{ width: "55%", mb: 0.5 }} />
          <Typography variant="body2" color="text.secondary" sx={{ px: 2, textAlign: "center" }}>
            {progress}
          </Typography>
        </Box>
      )}

      {!error && meshes && (
        <Canvas
          key={shot}
          dpr={[1, 2]}
          camera={{ fov: 45, position: [3, 2, 3], near: 0.05, far: 4000 }}
          gl={{ antialias: true }}
        >
          <color attach="background" args={["#0a0f16"]} />
          <hemisphereLight args={["#eaf4ff", "#0e141c", 0.85]} />
          <directionalLight position={[6, 10, 7]} intensity={1.9} />
          <directionalLight position={[-8, -4, -6]} intensity={0.5} color="#58a6ff" />
          <directionalLight position={[0, 4, -9]} intensity={0.35} color="#f778ba" />
          <Bounds fit clip observe margin={1.12}>
            {meshes.map((m, i) => (
              <mesh key={i} geometry={m.geometry}>
                <meshStandardMaterial
                  color={m.hasVertexColors ? "#ffffff" : m.color}
                  vertexColors={m.hasVertexColors}
                  metalness={0.22}
                  roughness={0.5}
                  side={THREE.DoubleSide}
                  envMapIntensity={0.6}
                />
                {showEdges && totalTriangles < EDGE_TRIANGLE_BUDGET && (
                  <Edges threshold={22} color="#9db8d2" />
                )}
              </mesh>
            ))}
          </Bounds>
          <Grid
            infiniteGrid
            cellSize={1}
            sectionSize={5}
            cellColor="#132030"
            sectionColor="#22405c"
            fadeDistance={90}
            fadeStrength={1.3}
          />
          <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
        </Canvas>
      )}

      {!error && !loading && meshes && (
        <>
          <Box
            sx={{
              position: "absolute",
              right: 10,
              top: 10,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
            }}
          >
            <Tooltip title="Afficher / masquer les arêtes du modèle" placement="left">
              <IconButton
                size="small"
                onClick={() => setShowEdges((v) => !v)}
                color={showEdges ? "success" : "default"}
                sx={{ bgcolor: "rgba(6, 12, 20, 0.88)", border: "1px solid #2d3744" }}
              >
                <LayersIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Relancer le cadrage automatique" placement="left">
              <IconButton
                size="small"
                onClick={() => setShot((v) => v + 1)}
                sx={{ bgcolor: "rgba(6, 12, 20, 0.88)", border: "1px solid #2d3744" }}
              >
                <CenterFocusStrongIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ position: "absolute", left: 10, bottom: 8, pointerEvents: "none", opacity: 0.75 }}
          >
            {fileName} · {stats.surfaces} surface{stats.surfaces > 1 ? "s" : ""} ·{" "}
            {stats.triangles.toLocaleString("fr-FR")} triangles · analyse en Web Worker (UI fluide) · souris : orbiter ·
            molette : zoom
          </Typography>
        </>
      )}
    </Box>
  );
}
