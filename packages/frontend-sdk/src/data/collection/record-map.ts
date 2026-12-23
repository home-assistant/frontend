import { getOwn } from "../../common/get-own";

/**
 * Reads the record of a context as a `ReadonlyMap` without copying it, because
 * the record is replaced on every change.
 */
export class RecordMap<T> implements ReadonlyMap<string, T> {
  private _size?: number;

  public constructor(private readonly _record: Readonly<Record<string, T>>) {}

  public get size(): number {
    this._size ??= Object.keys(this._record).length;
    return this._size;
  }

  public get(id: string): T | undefined {
    return getOwn(this._record, id);
  }

  public has(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(this._record, id);
  }

  public keys(): MapIterator<string> {
    return Object.keys(this._record).values();
  }

  public values(): MapIterator<T> {
    return Object.values(this._record).values();
  }

  public entries(): MapIterator<[string, T]> {
    return Object.entries(this._record).values();
  }

  public forEach(
    callback: (value: T, id: string, map: ReadonlyMap<string, T>) => void,
    thisArg?: unknown
  ): void {
    for (const [id, value] of Object.entries(this._record)) {
      callback.call(thisArg, value, id, this);
    }
  }

  public [Symbol.iterator](): MapIterator<[string, T]> {
    return this.entries();
  }
}
