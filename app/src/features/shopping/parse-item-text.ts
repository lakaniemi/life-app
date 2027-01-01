type ItemText = { name: string; quantity?: number };

// "2 milk" is two of Milk. A number above 99 is part of the name, so that
// "500 g minced meat" isn't 500 items.
export const parseItemText = (text: string): ItemText => {
  const trimmed = text.trim();
  const [, quantity, name] = /^([1-9]\d?)\s+(.+)$/.exec(trimmed) ?? [];

  return quantity !== undefined && name !== undefined
    ? { name, quantity: Number(quantity) }
    : { name: trimmed };
};
