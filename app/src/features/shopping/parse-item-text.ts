type ItemText = { name: string; quantity?: number };

export const parseItemText = (text: string): ItemText => {
  const trimmed = text.trim();
  const [, quantity, name] = /^([1-9]\d?)\s+(.+)$/.exec(trimmed) ?? [];

  return quantity !== undefined && name !== undefined
    ? { name, quantity: Number(quantity) }
    : { name: trimmed };
};
