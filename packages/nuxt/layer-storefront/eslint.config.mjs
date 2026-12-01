import { fileURLToPath } from 'node:url'
import { layerConfig } from '@uai/tooling/eslint'

export default layerConfig({
  entryPoint: fileURLToPath(new URL('../layer-ui/app/assets/css/main.css', import.meta.url))
})
