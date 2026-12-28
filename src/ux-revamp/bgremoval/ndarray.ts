// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * The few things `@imgly/background-removal` uses of the `ndarray` package: a typed array with a
 * shape, read and written by index. The real package builds its accessors with `new Function`,
 * which an extension page's script policy forbids, so the build swaps this in for it (see
 * scripts/build-extension.mjs).
 */

export interface PlainNdarray<T extends ArrayLike<number>> {
  data: T;
  shape: number[];
  stride: number[];
  offset: number;
  size: number;
  get: (...index: number[]) => number;
  set: (...indexAndValue: number[]) => void;
}

export function ndarray<T extends ArrayLike<number> & { [i: number]: number }>(
  data: T,
  shape: number[],
): PlainNdarray<T> {
  const stride: number[] = new Array(shape.length);
  let size = 1;
  for (let axis = shape.length - 1; axis >= 0; axis--) {
    stride[axis] = size;
    size *= shape[axis] as number;
  }
  const at = (index: number[]): number => {
    let position = 0;
    for (let axis = 0; axis < stride.length; axis++) {
      position += (stride[axis] as number) * (index[axis] as number);
    }
    return position;
  };
  return {
    data,
    shape,
    stride,
    offset: 0,
    size,
    get: (...index) => data[at(index)] as number,
    set: (...args) => {
      const value = args[args.length - 1] as number;
      data[at(args)] = value;
    },
  };
}
