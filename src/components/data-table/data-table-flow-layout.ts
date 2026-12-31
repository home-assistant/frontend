import { FlowLayout } from "@lit-labs/virtualizer/layouts/flow.js";

// The flow layout sizes rows outside the rendered range by the average row
// height, which one very tall row inflates, so the rows after it jump. Use
// the row's height from when it was last rendered, kept by row key as a
// search or sort moves rows to other indices. A row that was never rendered
// still gets the average.
export class DataTableFlowLayout extends FlowLayout {
  public keyFunction?: (item: unknown) => unknown;

  private _heights = new Map<unknown, number>();

  override updateItemSizes(
    sizes: Parameters<FlowLayout["updateItemSizes"]>[0]
  ) {
    if (this.keyFunction) {
      for (const [idx, size] of Object.entries(sizes)) {
        this._heights.set(
          this.keyFunction(this.items[Number(idx)]),
          size.height
        );
      }
    }
    super.updateItemSizes(sizes);
  }

  // eslint-disable-next-line @typescript-eslint/naming-convention
  override _getSize(idx: number): number | undefined {
    const size = super._getSize(idx);
    if (size !== undefined || !this.keyFunction) {
      return size;
    }
    return this._heights.get(this.keyFunction(this.items[idx]));
  }
}
