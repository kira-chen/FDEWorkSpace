// Axios 实例：原型阶段数据走本地 mock 层，接入后端时 api/xxx.js 改为调用此实例
import axios from 'axios'

const request = axios.create({ baseURL: '/api', timeout: 10000 })
export default request
