// tg/mixin.ts
// Minimal TS mixin helper to compose feature modules onto TelegramAPI.

type Constructor<T = object> = new (...args: never[]) => T;

export function applyMixins(Base: Constructor, mixins: Constructor[]): void {
  for (const mixin of mixins) {
    for (const name of Object.getOwnPropertyNames(mixin.prototype)) {
      if (name === 'constructor') continue;
      const descriptor = Object.getOwnPropertyDescriptor(mixin.prototype, name);
      if (descriptor) {
        Object.defineProperty(Base.prototype, name, descriptor);
      }
    }
  }
}
