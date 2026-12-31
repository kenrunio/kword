declare module "*.css";
declare module "*?raw" {
  const text: string;
  export default text;
}
declare module "*?worker" {
  const W: new () => Worker;
  export default W;
}
interface Window {
  aiw: {
    call(method: string, ...args: unknown[]): Promise<{ ok: true; value: unknown } | { ok: false; error: string }>;
    on(event: string, fn: (...a: any[]) => void): () => void;
    pathOf(file: File): string;
  };
}
