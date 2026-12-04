/** Wrangler bundles .wasm files as compiled modules (the Workers runtime refuses to compile Wasm from bytes). */
declare module "*.wasm" {
  const module: WebAssembly.Module;
  export default module;
}
