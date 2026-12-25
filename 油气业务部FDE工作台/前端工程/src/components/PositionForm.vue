<script setup>
import { computed } from 'vue'
import { positionOutline, symbols } from '../api/position.js'
const props = defineProps({ draft: Object, source: Object })
const p = computed(() => props.draft.position)
function suggest() {
  for (const [key, value] of Object.entries(positionOutline(props.draft, props.source)))
    if (!p.value[key]?.trim()) p.value[key] = value
}
</script>
<template>
  <div class="panel-title">
    <h3>数字员工平台 · {{ p.version }}</h3>
    <el-button plain type="primary" @click="suggest">根据场景补齐空项</el-button>
  </div>
  <div class="cols">
    <el-form-item label="平台岗位编号"
      ><el-input v-model.trim="p.code" maxlength="64" placeholder="如 IW-OG-1008"
    /></el-form-item>
    <el-form-item label="岗位图标"
      ><el-select v-model="p.icon" placeholder="选择业务类别"
        ><el-option v-for="v in symbols" :key="v" :value="v" /></el-select
    ></el-form-item>
  </div>
  <el-form-item label="平台岗位名称"
    ><el-input v-model="p.name" maxlength="100" :placeholder="source.positionName"
  /></el-form-item>
  <el-form-item label="岗位描述"
    ><el-input
      type="textarea"
      v-model="p.description"
      :rows="3"
      maxlength="2000"
      placeholder="职责范围、服务对象与任务边界"
  /></el-form-item>
  <el-form-item label="领用页文案"
    ><el-input
      type="textarea"
      v-model="p.claim"
      maxlength="1000"
      placeholder="说明适用人员、可用能力和开通条件"
  /></el-form-item>
  <el-form-item label="示例问题（每行 1 个，共 3 个不同问题）"
    ><el-input type="textarea" v-model="p.questions" :rows="3" maxlength="600"
  /></el-form-item>
  <el-form-item label="岗位 SOP"
    ><el-input
      type="textarea"
      v-model="p.sop"
      :rows="5"
      maxlength="6000"
      placeholder="处理顺序、引用依据、异常处理与人工确认要求"
  /></el-form-item>
  <el-form-item label="采集字段"
    ><el-input v-model="p.intake" maxlength="600" placeholder="用顿号分隔，例如井号、班组、发生时间"
  /></el-form-item>
  <el-form-item label="自动化任务"
    ><el-input
      v-model="p.automation"
      type="textarea"
      maxlength="1000"
      placeholder="每行一项，写明触发条件、执行内容和结果去向"
  /></el-form-item>
  <h3>已关联的 Skill · {{ draft.skills.length }}</h3>
  <p class="muted">{{ draft.skills.map((v) => v.name).join('、') || '请在“Skill”页签添加 Skill' }}</p>
</template>
<style scoped>
.cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  column-gap: 12px;
}
</style>
