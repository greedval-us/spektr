// Protocol strings can be newer than this client. Never treat an inherited key as a label.
export function lookup<T>(labels: Readonly<Record<string, T>>, key: string | undefined) {
  return key && Object.hasOwn(labels, key) ? labels[key] : undefined;
}
