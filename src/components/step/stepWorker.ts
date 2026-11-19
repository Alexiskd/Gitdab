import occtimportjs from "occt-import-js";
import wasmUrl from "occt-import-js/dist/occt-import-js.wasm?url";

export interface StepWorkerRequest {
  id: number;
  bytes: ArrayBuffer;
}

export interface StepWorkerMesh {
  name?: string;
  color?: [number, number, number, number?];
  position: Float32Array;
  normal?: Float32Array;
  index: Uint32Array;
  brepFaces: { first: number; count: number; color?: [number, number, number, number?] }[];
}

export type StepWorkerResponse =
  | { id: number; ok: true; meshes: StepWorkerMesh[] }
  | { id: number; ok: false; error: string };

interface OcctReadResult {
  success: boolean;
  meshes: {
    name?: string;
    color?: [number, number, number, number?];
    brep_faces?: { first: number; count: number; color?: [number, number, number, number?] }[];
    attributes: {
      position: { array: number[] | Float32Array };
      normal?: { array: number[] | Float32Array };
    };
    index: { array: number[] | Uint32Array };
  }[];
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<StepWorkerRequest>) => void) | null;
  postMessage: (message: StepWorkerResponse, transfer?: Transferable[]) => void;
};

const asFloat32 = (arr: number[] | Float32Array | undefined): Float32Array | undefined => {
  if (!arr) return undefined;
  if (arr instanceof Float32Array) return arr.slice();
  return Float32Array.from(arr);
};

ctx.onmessage = async (ev: MessageEvent<StepWorkerRequest>) => {
  const { id, bytes } = ev.data;
  try {
    const occt = await occtimportjs({ locateFile: () => wasmUrl });
    const result = occt.ReadStepFile(new Uint8Array(bytes), null) as OcctReadResult | null;
    if (!result || !result.meshes?.length) {
      throw new Error("Aucune géométrie exploitable trouvée dans ce fichier STEP.");
    }

    const meshes: StepWorkerMesh[] = result.meshes.map((m) => {
      const position = asFloat32(m.attributes.position.array)!;
      const normal = asFloat32(m.attributes.normal?.array);
      const index = m.index?.array?.length
        ? m.index.array instanceof Uint32Array
          ? m.index.array.slice()
          : Uint32Array.from(m.index.array as number[])
        : new Uint32Array();
      return {
        name: m.name,
        color: m.color,
        position,
        normal,
        index,
        brepFaces: m.brep_faces ?? [],
      };
    });

    const transfer: Transferable[] = [];
    for (const m of meshes) {
      transfer.push(m.position.buffer);
      if (m.normal) transfer.push(m.normal.buffer);
      transfer.push(m.index.buffer);
    }
    ctx.postMessage({ id, ok: true, meshes }, transfer);
  } catch (e) {
    ctx.postMessage({ id, ok: false, error: e instanceof Error ? e.message : "Échec de l'analyse STEP." });
  }
};
