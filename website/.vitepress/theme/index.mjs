import DefaultTheme from 'vitepress/theme'
import LandingPage from '../../landing/LandingPage.vue'
import HeroStage from '../../landing/HeroStage.vue'
import './custom.css'

// 落地页与文档页共用默认主题的导航、语言切换和页脚；
// 落地页只把正文区域换成整幅自绘版式（index.md 里 layout: page + sidebar: false）。
export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LandingPage', LandingPage)
    app.component('HeroStage', HeroStage)
  },
}
