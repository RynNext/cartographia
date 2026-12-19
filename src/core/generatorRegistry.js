/**
 * Реестр генераторов карт.
 * Ядро обращается к генераторам исключительно через этот контракт,
 * поэтому добавление новых режимов (космос, метро, фэнтези) не требует правок ядра.
 */
class GeneratorRegistry {
  constructor() {
    this.generators = new Map();
  }

  register(generator) {
    if (!generator || !generator.id || typeof generator.generate !== 'function') {
      throw new Error('Генератор должен содержать поля id и метод generate(params).');
    }
    this.generators.set(generator.id, generator);
  }

  get(id) {
    const gen = this.generators.get(id);
    if (!gen) {
      throw new Error(`Генератор с идентификатором "${id}" не зарегистрирован.`);
    }
    return gen;
  }

  list() {
    return Array.from(this.generators.values()).map(({ id, label, description }) => ({
      id,
      label,
      description,
    }));
  }
}

export const generatorRegistry = new GeneratorRegistry();