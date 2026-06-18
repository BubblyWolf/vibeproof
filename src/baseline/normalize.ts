export function redact(value: unknown, ignorePaths: string[]): unknown {
  if (ignorePaths.length === 0) {
    return value;
  }

  const clone: unknown = typeof structuredClone === "function"
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));

  for (const path of ignorePaths) {
    const segments = path.split(".");
    let current: unknown = clone;
    const stack: { parent: unknown; key: string | number; has: boolean }[] = [];

    // Traverse to build stack, checking existence
    let valid = true;
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const isLast = i === segments.length - 1;

      if (current === null || current === undefined) {
        valid = false;
        break;
      }

      if (Array.isArray(current)) {
        const index = Number(segment);
        if (Number.isNaN(index) || index < 0 || index >= current.length) {
          valid = false;
          break;
        }
        if (!isLast) {
          stack.push({ parent: current, key: index, has: true });
          current = current[index];
        } else {
          stack.push({ parent: current, key: index, has: true });
        }
      } else if (typeof current === "object") {
        const obj = current as Record<string, unknown>;
        const hasKey = Object.prototype.hasOwnProperty.call(obj, segment);
        if (!isLast) {
          if (!hasKey) {
            valid = false;
            break;
          }
          stack.push({ parent: current, key: segment, has: true });
          current = obj[segment];
        } else {
          stack.push({ parent: current, key: segment, has: hasKey });
        }
      } else {
        valid = false;
        break;
      }
    }

    if (!valid) {
      continue;
    }

    // Delete from root down
    const { parent, key, has } = stack[stack.length - 1];
    if (has && parent !== null && typeof parent === "object") {
      if (Array.isArray(parent)) {
        const index = Number(key);
        if (!Number.isNaN(index) && index >= 0 && index < parent.length) {
          parent.splice(index, 1);
        }
      } else {
        delete (parent as Record<string, unknown>)[key as string];
      }
    }
  }

  return clone;
}

export function stableStringify(value: unknown): string {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  const type = typeof value;
  if (type !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const items = value.map((v) => stableStringify(v));
    return `[${items.join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs = keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`);
  return `{${pairs.join(",")}}`;
}
