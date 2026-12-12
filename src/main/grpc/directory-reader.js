// Directory versions are opaque to the client and scoped to one service and channel.
// A concurrent read may replace the cache while this request is in flight.
export function createDirectoryReader(method, { activeChannel, unary }) {
  const directories = new WeakMap();
  return async request => {
    const channel = activeChannel();
    const previous = directories.get(channel);
    const page = await unary(method, { ...request, knownCollectionsVersion: previous?.version ?? '' }, channel);
    const version = page.collectionsVersion;
    if (!version) {
      directories.delete(channel);
      return page;
    }
    if (previous?.version === version) return { ...page, collections: previous.collections };
    directories.set(channel, { version, collections: page.collections });
    return page;
  };
}
