<template>
  <el-container class="app-layout">
    <el-aside width="204px" class="app-aside">
      <div class="app-brand">
        <div class="app-brand-mark">F</div>
        <div class="app-brand-text"><div class="app-brand-name">FDE 场景交付</div><div class="app-brand-sub">工作管理系统</div></div>
      </div>
      <div class="app-nav-title">工作台</div>
      <el-menu :default-active="active" router>
        <el-menu-item index="/customers"><el-icon><OfficeBuilding /></el-icon>客户</el-menu-item>
        <el-menu-item index="/candidates"><el-icon><Collection /></el-icon>岗位候选池</el-menu-item>
        <el-menu-item index="/scenes"><el-icon><Tickets /></el-icon>岗位卡片</el-menu-item>
      </el-menu>
      <div class="app-aside-foot">本地原型 · 数据保存在当前浏览器</div>
    </el-aside>
    <el-main class="app-main">
      <router-view :key="$route.path" />
    </el-main>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { OfficeBuilding, Collection, Tickets } from '@element-plus/icons-vue'

const route = useRoute()
const active = computed(() => route.meta.menu || route.path)
</script>
