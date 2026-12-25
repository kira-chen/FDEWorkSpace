<script setup>
import { ArrowUp, ArrowDown, Plus, Trash2 } from 'lucide-vue-next'
import DeliveryFiles from './DeliveryFiles.vue'
const props = defineProps({ row: Object, skills: Array })
defineEmits(['reading'])
function move(i, offset) {
  const rows = props.row.nodes
  rows.splice(i + offset, 0, ...rows.splice(i, 1))
}
</script>
<template>
  <div class="panel-title">
    <h3>流程步骤 · {{ row.nodes.length }}</h3>
    <el-button @click="row.nodes.push({ name: '', executor: '数字员工', skillId: '', action: '' })"
      ><Plus :size="14" />添加步骤</el-button
    >
  </div>
  <p class="muted" v-if="!row.nodes.length">按执行顺序添加步骤，标明数字员工处理和人工复核的分工。</p>
  <div class="step-card" v-for="(n, i) in row.nodes" :key="i">
    <div class="actions">
      <b>步骤 {{ i + 1 }}</b>
      <el-input
        v-model.trim="n.name"
        style="flex: 1; min-width: 145px"
        maxlength="80"
        placeholder="步骤名称（必填）"
      />
      <button type="button" class="iconbtn" title="上移" :disabled="!i" @click="move(i, -1)">
        <ArrowUp :size="16" />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="下移"
        :disabled="i === row.nodes.length - 1"
        @click="move(i, 1)"
      >
        <ArrowDown :size="16" />
      </button>
      <button type="button" class="iconbtn" title="删除步骤" @click="row.nodes.splice(i, 1)">
        <Trash2 :size="16" />
      </button>
    </div>
    <div class="actions">
      <el-select v-model="n.executor" aria-label="执行方" style="width: 142px" @change="n.skillId = ''">
        <el-option v-for="v in ['系统', '数字员工', '人工']" :key="v" :value="v" />
      </el-select>
      <el-select
        v-if="n.executor === '数字员工'"
        style="flex: 1; min-width: 165px"
        v-model="n.skillId"
        clearable
        filterable
        placeholder="关联 Skill"
        no-data-text="请先在“Skill”页签添加 Skill"
        @clear="n.skillId = ''"
      >
        <el-option v-for="k in skills" :key="k.rid" :label="k.name" :value="k.rid" />
      </el-select>
    </div>
    <el-input
      type="textarea"
      :autosize="{ minRows: 2, maxRows: 5 }"
      v-model="n.action"
      placeholder="动作、判断条件及例外处理"
      maxlength="2000"
    />
  </div>
  <div class="panel-title mt">
    <h3>数据依赖清单</h3>
    <el-button @click="row.dependencies.push({ name: '', ready: false, note: '' })"
      ><Plus :size="14" />添加数据项</el-button
    >
  </div>
  <div v-for="(d, i) in row.dependencies" :key="i" class="step-card">
    <div class="actions">
      <el-input
        v-model.trim="d.name"
        placeholder="数据项（必填）"
        maxlength="100"
        style="flex: 1; min-width: 150px"
      />
      <el-checkbox v-model="d.ready">已就绪</el-checkbox>
      <el-button link type="danger" @click="row.dependencies.splice(i, 1)">移除</el-button>
    </div>
    <el-input v-model="d.note" maxlength="500" placeholder="数据来源、待办说明或授权范围" />
  </div>
  <el-form-item class="mt" label="流程图"
    ><DeliveryFiles v-model="row.files" @reading="$emit('reading', $event)"
  /></el-form-item>
</template>
<style scoped>
.step-card {
  background: #f7f9fd;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 14px;
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.iconbtn:disabled {
  color: #b8c3d2;
}
</style>
