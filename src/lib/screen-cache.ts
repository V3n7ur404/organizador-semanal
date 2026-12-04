type CacheGroup = 'note' | 'calendar' | 'misc'

const storesByGroup = new Map<CacheGroup, Set<Map<string, unknown>>>()

export function createScreenCache<T>(group: CacheGroup = 'misc') {
  const store = new Map<string, T>()
  const stores = storesByGroup.get(group) ?? new Set<Map<string, unknown>>()
  stores.add(store)
  storesByGroup.set(group, stores)
  return {
    get: (key: string) => store.get(key),
    set: (key: string, value: T) => {
      store.set(key, value)
    },
  }
}

export function clearScreenCaches(...groups: CacheGroup[]) {
  const targets = groups.length > 0 ? groups : [...storesByGroup.keys()]
  targets.forEach((group) => storesByGroup.get(group)?.forEach((store) => store.clear()))
}
