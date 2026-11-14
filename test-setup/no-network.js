// Tests never touch the network: any fetch call throws.
globalThis.fetch = () => {
  throw new Error('Network access is disabled in tests');
};
