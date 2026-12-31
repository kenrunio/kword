import { contextBridge, ipcRenderer, webUtils } from "electron";

const on = (channel: string, fn: (...a: any[]) => void) => {
  const h = (_e: unknown, ...a: any[]) => fn(...a);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld("aiw", {
  call: (method: string, ...args: unknown[]) => ipcRenderer.invoke("call", method, ...args),
  on: (event: string, fn: (...a: any[]) => void) => on(`ev:${event}`, fn),
  pathOf: (file: File) => webUtils.getPathForFile(file),
});
