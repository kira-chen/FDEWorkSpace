// 客户接口（页面只调这层）
import { reply } from './mockPersist'
import * as m from './customerMock'
import { listCandidates } from './candidateMock'

export const fetchCustomers = (q) => reply(m.listCustomers(q))
export const fetchCustomer = (id) => reply(m.getCustomer(id))
export const fetchCustomerCandidates = (customerId) => reply(listCandidates({ customerId }))
export const fetchCustomerOptions = (currentId) => reply(m.customerOptions(currentId))
export const saveCustomer = (id, data) => reply(id ? m.updateCustomer(id, data) : m.createCustomer(data))
export const deleteCustomer = (id) => reply(m.removeCustomer(id))
