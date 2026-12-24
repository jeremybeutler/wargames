import { createApp } from 'vue'
import App from './App.vue'
import { reopenLastGame } from './lastGame'
import './style.css'
import './theme.css'

reopenLastGame()
createApp(App).mount('#app')

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
}
