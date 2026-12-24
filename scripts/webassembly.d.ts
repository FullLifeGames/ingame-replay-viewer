// The scripts' TypeScript library does not declare WebAssembly; the pages take it from the DOM's.
// What the scripts and the modules of src/web/wasm/ that they import use of it stands here (#248).
declare namespace WebAssembly {
  type ExportValue = object
  type ImportValue = object | number
  type Imports = Record<string, Record<string, ImportValue>>
  class Module {
    constructor(bytes: Uint8Array)
    private readonly compiled: true
  }
  interface Instance {
    readonly exports: Record<string, ExportValue>
  }
  function instantiate(module: Module, imports?: Imports): Promise<Instance>
}
