import { isObject, isValidArray } from '../utils/type'
import { forceScrollTop } from '../utils/dom/scroll'

// Find the first row whose bottom lies beyond the requested position.
function rowAtOffset(offsets, position) {
  let low = 0
  let high = offsets.length - 1
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (offsets[mid + 1] <= position) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return low
}

export function provide() {
  return { getBodyRowHeight: this.getBodyRowHeight }
}

export function data() {
  return {
    scrollToRowIndex: this.scrollToRow,
    virtualizedData: []
  }
}

export function created() {
  const { useVirtual, rowHeight, scroll = {} } = this

  if (useVirtual && !scroll.y) {
    throw new ReferenceError(
      `When open 'useVirtual' mode the property 'scroll.y' must be set as number to fixed header and calculates how many items should be render in table!`
    )
  }

  if (useVirtual && !rowHeight) {
    throw new ReferenceError(
      `When open 'useVirtual' mode the property 'rowHeight' must be set to a number or a row height function!`
    )
  }

  this.__prevStartIndex = 0
}

export const computed = {
  virtualized() {
    return !!(
      this.useVirtual &&
      this.rowHeight &&
      this.scroll &&
      this.scroll.y &&
      typeof this.scroll.y === 'number'
    )
  },

  currentDataSource() {
    if (isObject(this.expandable)) {
      return this.entireDataSource || []
    }

    return this.dataSource
  },

  currentDataLength() {
    return isValidArray(this.currentDataSource)
      ? this.currentDataSource.length
      : 0
  },

  rowMetrics() {
    if (typeof this.rowHeight !== 'function') {
      return null
    }

    const offsets = [0]
    const heights = []
    const rows = this.virtualized ? this.currentDataSource : this.dataSource
    rows.forEach((record, index) => {
      // TableBody already passes the flattened index for tree rows.
      const originalIndex = isNaN(+record.__flatIndex)
        ? index
        : record.__flatIndex
      const height = this.rowHeight(record, originalIndex)
      heights[originalIndex] = height
      offsets.push(offsets[index] + height)
    })
    return { offsets, heights }
  },

  wrapperSize() {
    if (!this.virtualized) return 0
    if (this.rowMetrics) {
      return this.rowMetrics.offsets[this.currentDataLength]
    }
    return this.currentDataLength * this.rowHeight
  },

  virtualVisibleItemsSize() {
    return this.virtualized && !this.rowMetrics
      ? Math.ceil(this.scroll.y / this.rowHeight)
      : 0
  },

  wrapperScrollTop() {
    return this.virtualized ? this.rowOffset(this.scrollToRowIndex) : 0
  },

  maxSliceBlockStep() {
    return this.virtualized && !this.rowMetrics
      ? Math.ceil(
          this.wrapperSize / (this.rowHeight * this.virtualVisibleItemsSize)
        )
      : 0
  }
}

export const watch = {
  dataSource: {
    immediate: true,
    handler(data) {
      if (data && data.length) {
        if (~this.scrollToRow) {
          this.updateScrollToRowIndex()
        }

        this.updateVirtualizedData(true)
      } else {
        this.virtualizedData = []
        this.entireDataSource = []
      }
    }
  },

  entireDataSource(data) {
    if (data && data.length) {
      this.updateVirtualizedData(true)
    } else {
      this.virtualizedData = []
    }
  },

  rowMetrics() {
    this.updateVirtualizedData(true)
  },

  'scroll.y'() {
    this.updateVirtualizedData(true)
  },

  scrollToRow() {
    this.updateScrollToRowIndex()
  }
}

export const methods = {
  getBodyRowHeight(record, index) {
    if (!this.rowMetrics) return this.rowHeight

    const originalIndex =
      this.virtualized && isNaN(+record.__flatIndex)
        ? this.scrollToRowIndex + index
        : index
    return this.rowMetrics.heights[originalIndex]
  },

  rowOffset(index) {
    if (this.rowMetrics) {
      const { offsets } = this.rowMetrics
      return offsets[Math.max(0, Math.min(index, offsets.length - 1))]
    }
    return index * this.rowHeight
  },

  getVisibleRange(offset) {
    if (this.rowMetrics) {
      const { offsets } = this.rowMetrics
      const viewport = this.scroll.y
      // Buffer one viewport above and below the visible rows.
      const bottom = offset + 2 * viewport
      const end = rowAtOffset(offsets, bottom)
      return {
        start: rowAtOffset(offsets, Math.max(0, offset - viewport)),
        end: end < this.currentDataLength && offsets[end] < bottom ? end + 1 : end
      }
    }

    let start = Math.floor(offset / this.rowHeight) || 0
    const N = this.virtualVisibleItemsSize || 0
    const MIN_INDEX = 0
    let end = start + N || 0

    this.__CURRENT_N_STEP = Math.ceil(
      offset / (this.rowHeight * this.virtualVisibleItemsSize)
    )

    if (start < N) {
      start = MIN_INDEX
      end += N
    } else {
      start = start - N
      end += N
    }

    return {
      start,
      end
    }
  },

  updateVirtualizedData(scrollTop = 0, forceUpdate) {
    if (!this.virtualized) {
      return
    }
    if (scrollTop === true) {
      scrollTop = this.__PREV_SCROLL_TOP || 0
      forceUpdate = true
    }

    const { start, end } = this.getVisibleRange(scrollTop)
    this.__PREV_SCROLL_TOP = scrollTop
    const shouldUpdate = this.rowMetrics
      ? start !== this.__PREV_START_INDEX || end !== this.__PREV_END_INDEX
      : this.__CURRENT_N_STEP !== this.__PREV__CURRENT_N_STEP

    if (!shouldUpdate && !forceUpdate) {
      return
    }

    this.__PREV__CURRENT_N_STEP = this.__CURRENT_N_STEP
    this.__PREV_START_INDEX = start
    this.__PREV_END_INDEX = end

    this.scrollToRowIndex = start
    this.virtualizedData = this.currentDataSource.slice(start, end)
  },

  updateScrollToRowIndex() {
    this.$nextTick(() => {
      if (this.$ready && ~this.scrollToRow && this.rowHeight) {
        const { scrollBodyRef } = this.$refs

        if (scrollBodyRef) {
          forceScrollTop(this.rowOffset(this.scrollToRow), scrollBodyRef)
        }
      }
    })
  },

  renderVirtualizedWrapper(baseTable) {
    return (
      <div
        class={`${this.prefixCls}-virtual-wrapper`}
        style={{
          position: 'relative',
          height: this.wrapperSize + 'px'
        }}
      >
        <div
          class={`${this.prefixCls}-virtual-inner`}
          style={{
            // position: "relative",
            willChange: 'transform',
            WebkitOverflowScrolling: 'touch',
            transform: `translateY(${this.wrapperScrollTop}px)`
          }}
        >
          {baseTable}
        </div>
      </div>
    )
  }
}
