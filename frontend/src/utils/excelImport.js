// Excel 导入测试集：只认表头「输入」「标准答案」两列（顺序不限，多余列忽略）
import * as XLSX from 'xlsx'

/**
 * @param {File} file
 * @returns {Promise<{ rows: { input: string, expected: string }[], error: string }>}
 */
export function parseTestCaseExcel(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' })
        const sheet = wb.Sheets[wb.SheetNames[0]]
        const json = XLSX.utils.sheet_to_json(sheet, { defval: '' })
        if (!json.length) return resolve({ rows: [], error: '表格无数据' })
        const first = json[0]
        const hasCols = '输入' in first && '标准答案' in first
        if (!hasCols) return resolve({ rows: [], error: '表头需包含「输入」和「标准答案」两列' })
        const rows = json
          .map((r) => ({ input: String(r['输入'] ?? '').trim(), expected: String(r['标准答案'] ?? '').trim() }))
          .filter((r) => r.input || r.expected)
        resolve({ rows, error: '' })
      } catch {
        resolve({ rows: [], error: '文件解析失败，请确认是 .xlsx / .xls 文件' })
      }
    }
    reader.onerror = () => resolve({ rows: [], error: '文件读取失败' })
    reader.readAsArrayBuffer(file)
  })
}
