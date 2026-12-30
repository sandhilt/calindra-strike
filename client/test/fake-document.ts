/** The plate, the labels and the fur draw on a canvas; the tests read geometry and names, so every canvas call is a no-op. */
const noop = () => {};
const measured = { width: 20 };
const known: Record<PropertyKey, unknown> = {
  measureText: () => measured,
  createRadialGradient: () => ({ addColorStop: noop }),
  createLinearGradient: () => ({ addColorStop: noop }),
};
const context = new Proxy(known, { get: (target, key) => (key in target ? target[key] : noop) });

export function installFakeDocument(): void {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
}
