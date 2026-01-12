import { defineManifest } from '@crxjs/vite-plugin'
import packageJson from '../package.json'

const { version } = packageJson

export default defineManifest(async () => ({
  manifest_version: 3,
  name: 'クラップレシピリーダー',
  version,
  description: '料理中に手を叩くだけでレシピをスクロールできるChrome拡張機能',
  icons: {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png'
  },

  permissions: [
    'storage',
    'activeTab',
    'scripting',
    'offscreen'
  ],

  host_permissions: [
    '<all_urls>'
  ],

  action: {
    default_popup: 'src/popup/popup.html'
  },

  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module'
  },

  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/content-script.ts']
    }
  ],

  web_accessible_resources: [
    {
      resources: ['src/offscreen/offscreen.html'],
      matches: ['<all_urls>']
    }
  ]
}))
