import { SINGLE_SELECTION_MODE } from '../interface'

export function data() {
  if (this.rowSelection) {
    const { selectedRowKeys = [] } = this.rowSelection || {}

    // The default select mode is `radio`
    if (!this.rowSelection.type) {
      this.rowSelection.type = SINGLE_SELECTION_MODE
    }

    return {
      // The below data will be passed in form component props
      selectedRowKeys
    }
  }
}

export const methods = {
  /**
   * 判断当前行是否是选中状态
   * @param {RowKey} rowKey
   */
  isRowSelected(rowKey) {
    return this.selectedRowKeys.includes(this.adaptRowKey(rowKey))
  },

  /**
   * 当前行是否选中状态
   * @param {RowKey} rowKey
   */
  toggleRowSelection(rowKey, nativeEvent) {
    if (rowKey == null) return

    let record = this.adaptKeyToRow(rowKey)
    rowKey = this.adaptRowKey(record)

    if (rowKey != null) {
      const { type } = this.rowSelection || {}
      let isSelected = false

      if (type === 'radio') {
        isSelected = this.isRowSelected(rowKey)

        if (isSelected) {
          this.selectedRowKeys = []
        } else {
          this.selectedRowKeys = [rowKey]
        }
      }

      if (type === 'checkbox') {
        isSelected = this.isRowSelected(rowKey)
        this.selectedRowKeys = isSelected
          ? this.selectedRowKeys.filter((key) => key !== rowKey)
          : [...this.selectedRowKeys, rowKey]
      }

      const selected = !isSelected

      this.$emit(
        'select-change',
        record,
        selected,
        this.selectedRowKeys,
        nativeEvent
      )
    }
  }
}
