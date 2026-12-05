import { reactive } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { t } from '../i18n'

// 网关下发写的虚拟供应商名（Codex 的 TOML ID 只支持英文，名字不能改）
const ROUTER_NAME = 'router'

// 每个 app 一份托管状态（模块级共享）：同一页面里多个标签组件、以及页面 refresh()
// 都读写同一份，避免每次 refresh 重复读同一个 agent 配置文件。
const states = new Map()
// 「已解除接管」提示只弹一次：500ms 轮询或多次 refresh 命中的都是同一条 released
const notified = new Set()

const stateOf = (app) => {
  if (!states.has(app)) {
    states.set(app, reactive({ managed: false, state: '', error: '', models: 0, at: 0, released: false }))
  }
  return states.get(app)
}

// 判断某个供应商条目是不是网关下发的 router：所有 agent 侧键名恒为 router
const isRouterEntry = (name) => String(name || '').trim() === ROUTER_NAME

export function useGatewayTakeover(app) {
  const state = stateOf(app)

  // 读取托管状态：带 app 时 preload 会顺带校验 router 条目的指纹，
  // 手动改过（改 key / baseUrl / 模型 / 删除 / 导入覆盖）会返回 released 并删掉记录
  const refresh = () => {
    let res = null
    try {
      res = window.services.getAutoRouteTakeover(app)
    } catch (e) {
      // 读失败保持上一次状态：不能把读取错误当成解除接管
      return state
    }
    const record = (res && res.apps && res.apps[app]) || null
    const info = (res && res.app) || {}
    state.managed = !!info.managed
    state.state = info.state || ''
    state.released = !!info.released
    state.error = record ? record.error || '' : ''
    state.models = record ? record.models || 0 : 0
    state.at = record ? record.at || 0 : 0
    if (state.released) {
      if (!notified.has(app)) {
        notified.add(app)
        MessagePlugin.info(t('common.gatewayTakeoverReleased'))
      }
    } else if (state.managed) {
      // 重新接管后允许下一次解除再提示一次
      notified.delete(app)
    }
    return state
  }

  // 解除接管：只删记录，不动 agent 配置（网关页「取消接管」与页面手动修改都走这里）
  const release = () => {
    let res = null
    try {
      res = window.services.releaseAutoRouteTakeover(app)
    } catch (e) {
      MessagePlugin.error(e.message || String(e))
      return false
    }
    state.managed = false
    state.state = ''
    state.released = false
    return !!(res && res.ok !== false)
  }

  return { takeover: state, refresh, release, isRouterEntry }
}
