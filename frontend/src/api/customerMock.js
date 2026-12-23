// 客户：种子数据 + 增删改查
import { createTable, byUpdatedDesc } from './mockPersist'
import { candidateTable } from './candidateMock'

const T0 = '2026-12-01T09:00:00.000Z'
const seed = () => [
  {
    id: 'CUS-0001', fullName: '新疆油田数智公司', region: ['新疆维吾尔自治区', '乌鲁木齐市'],
    mainBusiness: '油气田数字化、智能化建设', bizYear: '',
    bizStatus: '暂无', iflytekHistory: '暂无', departments: '暂无',
    contacts: [],
    iflytekSales: '', iflytekConsultant: '', remark: '',
    createdAt: T0, updatedAt: T0, deleted: false, deletedAt: null
  }
]

export const customerTable = createTable('customers', 2, seed)

export function listCustomers({ keyword = '' } = {}) {
  const cands = candidateTable.alive()
  return customerTable
    .alive()
    .filter((c) => !keyword || c.fullName.includes(keyword))
    .map((c) => ({ ...c, candidateCount: cands.filter((x) => x.customerId === c.id).length }))
    .sort(byUpdatedDesc)
}
export const getCustomer = (id) => customerTable.find(id) || null
export const createCustomer = (data) => customerTable.insert('CUS', data)
export const updateCustomer = (id, data) => customerTable.update(id, data)
export const removeCustomer = (id) => customerTable.remove(id)
/** 下拉选项：未删除客户；若传入当前值且已删除，附带一项「（已删除）」 */
export function customerOptions(currentId) {
  const opts = customerTable.alive().map((c) => ({ value: c.id, label: c.fullName }))
  const cur = currentId && customerTable.find(currentId)
  if (cur && cur.deleted) opts.unshift({ value: cur.id, label: `${cur.fullName}（已删除）`, disabled: true })
  return opts
}
export const customerRef = (id) => customerTable.refOf(id, 'fullName')
