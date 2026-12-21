export function readPreference<Option extends string>(
  key: string,
  options: readonly [Option, ...Option[]],
): Option {
  try {
    const stored = localStorage.getItem(key)
    return options.find((option) => option === stored) ?? options[0]
  } catch {
    return options[0]
  }
}

export function storePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}
