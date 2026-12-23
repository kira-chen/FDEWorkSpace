<!-- 客户新建 / 编辑抽屉 -->
<template>
  <el-drawer :model-value="modelValue" :title="id ? '编辑客户' : '新建客户'" size="960px" destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)" @open="init">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="136px">
      <el-form-item label="客户全称" prop="fullName"><el-input v-model="form.fullName" /></el-form-item>
      <el-form-item label="所在省市" prop="region">
        <el-cascader v-model="form.region" :options="pcTextArr" placeholder="请选择省 / 市" style="width: 100%" />
      </el-form-item>
      <el-form-item label="主营业务"><el-input v-model="form.mainBusiness" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item label="经营情况年份"><el-date-picker v-model="form.bizYear" type="year" value-format="YYYY" placeholder="选择年份" /></el-form-item>
      <el-form-item label="最近一年经营情况"><el-input v-model="form.bizStatus" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item label="和讯飞的历史合作情况"><el-input v-model="form.iflytekHistory" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item label="内部部门划分"><el-input v-model="form.departments" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item label="对接人" prop="contacts">
        <EditableTable v-model="form.contacts" :columns="contactCols" :min="1" :sortable="false" :touched="touched" style="width: 100%" />
      </el-form-item>
      <el-form-item label="讯飞销售" prop="iflytekSales"><el-input v-model="form.iflytekSales" /></el-form-item>
      <el-form-item label="讯飞咨询" prop="iflytekConsultant"><el-input v-model="form.iflytekConsultant" /></el-form-item>
      <el-form-item label="其他备注"><el-input v-model="form.remark" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
    </el-form>
    <template #footer>
      <div class="drawer-foot">
        <el-button @click="$emit('update:modelValue', false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { pcTextArr } from 'element-china-area-data'
import EditableTable from '@/components/EditableTable.vue'
import { fetchCustomer, saveCustomer } from '@/api/customer'

const props = defineProps({ modelValue: Boolean, id: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue', 'saved'])

const empty = () => ({
  fullName: '', region: [], mainBusiness: '', bizYear: '', bizStatus: '', iflytekHistory: '', departments: '',
  contacts: [{ name: '', dept: '' }], iflytekSales: '', iflytekConsultant: '', remark: ''
})
const form = ref(empty())
const formRef = ref()
const saving = ref(false)
const touched = ref(false)
const contactCols = [
  { key: 'name', label: '姓名', required: true },
  { key: 'dept', label: '所属部门' }
]
const req = (msg) => [{ required: true, message: msg, trigger: 'blur' }]
const rules = {
  fullName: req('请输入客户全称'),
  region: [{ required: true, type: 'array', min: 1, message: '请选择所在省市', trigger: 'change' }],
  iflytekSales: req('请输入讯飞销售'),
  iflytekConsultant: req('请输入讯飞咨询'),
  contacts: [{ required: true, validator: (_, v, cb) => (v.length && v.every((c) => c.name) ? cb() : cb(new Error('请填写对接人姓名'))) }]
}

async function init() {
  touched.value = false
  form.value = props.id ? { ...empty(), ...(await fetchCustomer(props.id)) } : empty()
}
async function submit() {
  touched.value = true
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  try {
    const { id, createdAt, updatedAt, deleted, deletedAt, ...data } = form.value
    const saved = await saveCustomer(props.id, data)
    ElMessage.success('已保存')
    emit('update:modelValue', false)
    emit('saved', saved)
  } finally {
    saving.value = false
  }
}
defineExpose({ submit })
</script>
