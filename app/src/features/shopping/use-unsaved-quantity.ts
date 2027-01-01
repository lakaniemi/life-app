import { useEffect, useEffectEvent, useState } from "react";

const saveDelay = 500;

// Shows each tap on a quantity at once, but saves only the last one: changes to
// the lists are saved one at a time, so a request per tap would hold up the
// others.
export const useUnsavedQuantity = (
  savedQuantity: number | undefined,
  save: (quantity: number) => void,
) => {
  const [unsaved, setUnsaved] = useState<number>();

  // Kept until the saved quantity catches up, not only until it's sent.
  // Otherwise the old number would flash in between.
  if (
    unsaved !== undefined &&
    (savedQuantity === undefined || savedQuantity === unsaved)
  ) {
    setUnsaved(undefined);
  }

  const saveUnsaved = useEffectEvent(() => {
    if (unsaved !== undefined) {
      save(unsaved);
    }
  });

  useEffect(() => {
    if (unsaved === undefined) {
      return undefined;
    }
    const timer = setTimeout(() => {
      saveUnsaved();
    }, saveDelay);
    return () => {
      clearTimeout(timer);
    };
  }, [unsaved]);

  useEffect(
    () => () => {
      saveUnsaved();
    },
    [],
  );

  return {
    quantity: unsaved ?? savedQuantity,
    setQuantity: setUnsaved,
    discard: () => {
      setUnsaved(undefined);
    },
  };
};
