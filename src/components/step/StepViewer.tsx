import { useEffect, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Bounds, Grid, OrbitControls } from "@react-three/drei";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import { ghBytes } from "../../api/github";

interface OcctMesh {
  name?: string;
  color?: [number, number, number, number?];
  attributes: {
    position: { array: number[] | Float32Array };
    normal?: { array: number[] | Float32Array };
  };
  index: { array: number[] | Uint32Array };
}

interface OcctResult {
  success: boolean;
  meshes: OcctMesh[];
}

interface StepMesh {
  geometry: THREE.BufferGeometry;
  color: string;
}

const FALLBACK_COLOR = "#6ea8ff";

const toHex = (c?: [number, number, number, number?]) => {
  if (!c || c.length < 3) return FALLBACK_COLOR;
  const [r, g, b] = c;
  const to255 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return `#${[r, g, b].map((v) => to255(v).toString(16).padStart(2, "0")).join("")}`;
};

const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

export default function StepViewer({ owner, repo, path, branch, fileName }: {
  owner: string;
  repo: string;
  path: string;
  branch: string;
  fileName: string;
}) {
  const [meshes, setMeshes] = useState<StepMesh[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState("Téléchargement du fichier…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let dead = false;
    const created: THREE.BufferGeometry[] = [];
    setMeshes(null);
    setLoading(true);
    setError(null);
    setProgress("Téléchargement du fichier…");

    (async () => {
      try {
        const bytes = await ghBytes(`/repos/${owner}/${repo}/contents/${encodePath(path)}${branch ? `?ref=${branch}` : ""}`);
        if (dead) return;

        setProgress("Chargement du moteur 3D (Open CASCADE WASM)…");
        const [{ default: occtimportjs }, { default: wasmUrl }] = await Promise.all([
          import("occt-import-js"),
          import("occt-import-js/dist/occt-import-js.wasm?url") as Promise<{ default: string }>,
        ]);
        const occt = await occtimportjs({ locateFile: () => wasmUrl });
        if (dead) return;

        setProgress("Construction de la maquette 3D…");
        const result = occt.ReadStepFile(bytes, null) as OcctResult | null;
        if (!result || !result.meshes?.length) {
          throw new Error("Aucune géométrie exploitable trouvée dans ce fichier STEP.");
        }

        const next: StepMesh[] = [];
        for (const m of result.meshes) {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.Float32BufferAttribute(m.attributes.position.array as number[], 3));
          if (m.attributes.normal) {
            geometry.setAttribute("normal", new THREE.Float32BufferAttribute(m.attributes.normal.array as number[], 3));
          } else {
            geometry.computeVertexNormals();
          }
          if (m.index?.array?.length) {
            geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(m.index.array as number[]), 1));
          }
          created.push(geometry);
          next.push({ geometry, color: toHex(m.color) });
        }

        if (!dead) setMeshes(next);
      } catch (e) {
        if (!dead) setError(e instanceof Error ? e.message : "Impossible de charger ce fichier STEP.");
      } finally {
        if (!dead) setLoading(false);
      }
    })();

    return () => {
      dead = true;
      created.forEach((g) => g.dispose());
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
          <CircularProgress size={30} />
          <Typography variant="body2" color="text.secondary">
            {progress}
          </Typography>
        </Box>
      )}

      {!error && meshes && (
        <Canvas dpr={[1, 2]} camera={{ fov: 45, position: [3, 2, 3] }}>
          <color attach="background" args={["#0a0f16"]} />
          <hemisphereLight args={["#e6f2ff", "#10161f", 0.75]} />
          <directionalLight position={[6, 9, 7]} intensity={1.7} />
          <directionalLight position={[-7, -4, -6]} intensity={0.45} color="#58a6ff" />
          <Bounds fit clip observe margin={1.15}>
            {meshes.map((m, i) => (
              <mesh key={i} geometry={m.geometry}>
                <meshStandardMaterial
                  color={m.color}
                  metalness={0.3}
                  roughness={0.55}
                  side={THREE.DoubleSide}
                />
              </mesh>
            ))}
          </Bounds>
          <Grid
            infiniteGrid
            cellSize={1}
            sectionSize={5}
            cellColor="#14202c"
            sectionColor="#1f3348"
            fadeDistance={80}
            fadeStrength={1.4}
          />
          <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
        </Canvas>
      )}

      {!error && !loading && meshes && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ position: "absolute", left: 10, bottom: 8, pointerEvents: "none", opacity: 0.75 }}
        >
          {fileName} · {meshes.length} surface{meshes.length > 1 ? "s" : ""} · souris : orbiter · molette : zoom
        </Typography>
      )}
    </Box>
  );
}
