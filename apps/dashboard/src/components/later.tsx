'use client';

import { type ComponentType, useEffect, useState } from 'react';

const all: (() => Promise<unknown>)[] = [];

/**
 * A part that no page needs at first, so its script comes after the page. Not
 * next/dynamic: React may hold back what follows a placeholder for 300 ms, also
 * when the script is already there. Here a loaded part opens at once.
 */
export function later<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
): ComponentType<Props> {
  let Part: ComponentType<Props> | undefined;
  const get = async () => (Part = await load());
  all.push(get);
  return function Later(props: Props) {
    const [Loaded, setLoaded] = useState(() => Part);
    useEffect(() => {
      if (!Loaded) void get().then((part) => setLoaded(() => part));
    }, [Loaded]);
    return Loaded ? <Loaded {...props} /> : null;
  };
}

/** Loads them all once the page has had its time, before anyone opens one. */
export function useLaterParts() {
  useEffect(() => {
    const timer = setTimeout(() => all.forEach((get) => void get()), 2000);
    return () => clearTimeout(timer);
  }, []);
}
