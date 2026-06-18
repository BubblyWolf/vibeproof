import fg from "fast-glob";

export async function discoverFiles(
  root: string,
  include: string[],
  exclude: string[],
): Promise<string[]> {
  const ignore = exclude.map((dir) => `**/${dir}/**`);
  const entries = await fg(include, {
    cwd: root,
    ignore,
    dot: false,
    onlyFiles: true,
    absolute: false,
  });
  const normalized = entries.map((p) => p.replace(/\\/g, "/"));
  const unique = Array.from(new Set(normalized));
  unique.sort();
  return unique;
}