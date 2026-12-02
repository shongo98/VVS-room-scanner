// Downloads a sample room splat (the "room" scene from the Mip-NeRF 360
// dataset, Barron et al.) so the viewer can be tried without the server.
import { mkdir, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SOURCE = "https://huggingface.co/datasets/Isateles/splats/resolve/main/room.splat";
const out = fileURLToPath(new URL("../public/samples/room.splat", import.meta.url));

try {
  await access(out);
  console.log("Sample already downloaded:", out);
} catch {
  await mkdir(fileURLToPath(new URL("../public/samples/", import.meta.url)), { recursive: true });
  console.log("Downloading sample room (~85 MB)…");
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  await writeFile(out, Buffer.from(await res.arrayBuffer()));
  console.log("Saved", out);
}
