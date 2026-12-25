import { fileURLToPath } from 'node:url'

// 默认更新交付目录中唯一的离线入口。构建脚本和离线回归使用同一位置。
export const demoFile = fileURLToPath(new URL('../../FDE工作台Demo.html', import.meta.url))
