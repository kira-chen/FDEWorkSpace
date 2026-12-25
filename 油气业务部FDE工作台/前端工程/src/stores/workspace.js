import { defineStore } from 'pinia'
import { computed, ref, shallowRef, readonly } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api/index.js'

export const useWorkspace = defineStore('workspace', () => {
  const item = shallowRef(null),
    busy = ref(false),
    error = ref(''),
    notice = ref(''),
    temporary = ref(false),
    stale = ref(false)
  const db = computed(() => (item.value ? readonly(item.value.data) : null))
  async function load() {
    busy.value = true
    try {
      const response = await api.get('/workspace')
      item.value = response.data.item
      temporary.value = response.data.temporary
      notice.value = response.data.notice || ''
      error.value = ''
      stale.value = false
    } catch (e) {
      error.value = e.message || '浏览器存储不可用，请启用后重试'
    } finally {
      busy.value = false
    }
  }
  async function run(action, payload = {}, title = '已保存') {
    if (busy.value) return false
    busy.value = true
    try {
      const path = location.hash.slice(1).split('?')[0] || '/'
      const response = await api.post('/commands', { action, payload, title, path })
      item.value = response.data.item
      if (title) ElMessage.success(title)
      return response.data.result
    } catch (e) {
      if (e.message.includes('其他标签页')) stale.value = true
      ElMessage.error(e.message || '保存失败，请重试')
      return false
    } finally {
      busy.value = false
    }
  }
  return { item, db, busy, error, notice, temporary, stale, load, run }
})
