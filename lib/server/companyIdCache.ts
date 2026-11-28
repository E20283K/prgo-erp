// Korxona kodi → ID xaritasi deyarli o'zgarmaydi, lekin deyarli har bir API so'rovi uni
// DB'dan qayta o'qiydi. Bu kesh har bir resolver natijasini jarayon ichida saqlaydi
// va bir vaqtdagi so'rovlarni bitta DB so'roviga birlashtiradi.

const TTL_MS = 5 * 60_000;

const holder = globalThis as unknown as {
  __pgCompanyIdCache?: Map<string, { promise: Promise<string>; until: number }>;
};
const cache = (holder.__pgCompanyIdCache ??= new Map());

/** `scope` — resolver nomi: kod topilmaganda har resolverning o'z zaxira qoidasi bor. */
export function cachedCompanyId(scope: string, code: string, resolve: () => Promise<string>): Promise<string> {
  const key = `${scope}:${code}`;
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.promise;

  const promise = resolve();
  cache.set(key, { promise, until: Date.now() + TTL_MS });
  // Xato keshda qolmasin — keyingi so'rov qayta urinadi
  promise.catch(() => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
  });
  return promise;
}
