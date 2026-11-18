declare module "occt-import-js" {
  export interface OcctImportParams {
    locateFile?: (path: string, prefix: string) => string;
    wasmBinary?: ArrayBuffer;
  }

  export interface OcctMesh {
    name?: string;
    color?: [number, number, number, number?];
    brep_faces?: { first: number; count: number; color?: [number, number, number, number?] }[];
    attributes: {
      position: { array: number[] | Float32Array };
      normal?: { array: number[] | Float32Array };
      uv?: { array: number[] | Float32Array };
    };
    index: { array: number[] | Uint32Array };
  }

  export interface OcctResult {
    success: boolean;
    root?: unknown;
    meshes: OcctMesh[];
  }

  export interface OcctInstance {
    ReadStepFile(buffer: Uint8Array, params: Record<string, unknown> | null): OcctResult | null;
    ReadBrepFile(buffer: Uint8Array, params: Record<string, unknown> | null): OcctResult | null;
    ReadIgesFile(buffer: Uint8Array, params: Record<string, unknown> | null): OcctResult | null;
    Convert(occShape: unknown, params: Record<string, unknown> | null): OcctResult | null;
    Free(occShape: unknown): void;
  }

  export default function occtimportjs(params?: OcctImportParams): Promise<OcctInstance>;
}
